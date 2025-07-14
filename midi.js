// 変数とDOM要素の取得
const chordElem = document.getElementById('chord'); // <div id="chord"></div>
const midiElem = document.getElementById('midi'); // <div id="midi"></div>
const midiSelect = document.getElementById('midiSelect'); // <select id="midiSelect"></select>
const debugElem = document.getElementById('debug'); // <pre id="debug"></pre>（任意）

let updateTimeout;
let lastChord = ''; // 最後に判定したコードを保持

const noteNamesSharp = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const noteNamesFlat = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

function getNoteNames() {
  const flatCheckbox = document.getElementById('flatCheckbox');
  return flatCheckbox && flatCheckbox.checked ? noteNamesFlat : noteNamesSharp;
}

let pressedNotes = [];
let currentInput = null;

// デバッグ用表示関数
function logDebug(text) {
  if (debugElem) debugElem.textContent = text;
}

// MIDI番号からノート名に変換
function midiNoteToName(noteNumber) {
  return getNoteNames()[noteNumber % 12];
}

function getDiatonicChords(key) {
  const isMinor = key.endsWith('m');
  const rootName = key.replace('m', '');
  const rootIndex = noteNamesSharp.indexOf(rootName);

  // メジャースケールとマイナースケールのコード構成
  const intervals = isMinor ? [0, 2, 3, 5, 7, 8, 10] // 自然的短音階（ナチュラルマイナー）
    :
    [0, 2, 4, 5, 7, 9, 11]; // 長音階（メジャースケール）

  const qualities = isMinor ? ['m', 'dim', 'M', 'm', 'm', 'M', 'M'] // Amのとき: Am Bdim C Dm Em F G
    :
    ['M', 'm', 'm', 'M', 'M', 'm', 'dim']; // Cのとき: C Dm Em F G Am Bdim

  const chords = intervals.map((interval, i) => {
    const pitch = (rootIndex + interval) % 12;
    const name = getNoteNames()[pitch];
    const quality = qualities[i];

    return name + (quality === 'M' ? '' : quality); // "M"は何も付けない
  });

  return chords;
}


// コード判定関数（ここはお好みでカスタマイズ可能）
function detectChord(noteNumbers) {
  const pitchClasses = [...new Set(noteNumbers.map(n => n % 12))];
  pitchClasses.sort((a, b) => a - b);

  let debugText = `🎹 入力ノート: ${noteNumbers.join(', ')}\n`;
  debugText += `🎼 ピッチクラス: ${pitchClasses.join(', ')}\n`;

  let bestChord = '???';
  let bestScore = 0;

  // Degree表記用
  const degreeCheckbox = document.getElementById('degreeCheckbox');
  const keySelectElem = document.getElementById('keySelect');
  let diatonicChords = [];
  let degreeNames = [];
  if (degreeCheckbox && degreeCheckbox.checked && keySelectElem) {
    diatonicChords = getDiatonicChords(keySelectElem.value);
    degreeNames = [
      'I', 'IIm', 'IIIm', 'IV', 'V', 'VIm', 'VIIdim'
    ];
    if (keySelectElem.value.endsWith('m')) {
      degreeNames = ['Im', 'IIdim', 'III', 'IVm', 'Vm', 'VI', 'VII'];
    }
  }

  for (const root of pitchClasses) {
    const rootNotes = noteNumbers.filter(n => n % 12 === root);
    const rootNote = Math.min(...rootNotes);

    const intervals = noteNumbers
      .filter(n => n !== rootNote)
      .map(n => (n - rootNote + 120) % 12);

    debugText += `\n🎵 ルート: ${getNoteNames()[root]} (MIDI: ${rootNote})\n`;
    debugText += `📏 インターバル: ${intervals.join(', ')}\n`;

    const has2 = intervals.includes(2);
    const has3 = intervals.includes(3);
    const has4 = intervals.includes(4);
    const has5 = intervals.includes(5);
    const has6 = intervals.includes(6);
    const has7 = intervals.includes(7);
    const has8 = intervals.includes(8);
    const has9 = intervals.includes(9);
    const has10 = intervals.includes(10);
    const has11 = intervals.includes(11);

    const hasMajorThird = has4;
    const hasMinorThird = has3;
    const hasAnyThird = hasMajorThird || hasMinorThird;

    let baseChord = '???';
    let score = 0;

    // 判定優先度を考慮してスコアをつける
    if (has4 && has7 && has10) {
      baseChord = getNoteNames()[root] + '7';
      score = 6;
    } else if (has4 && has7 && has11) {
      baseChord = getNoteNames()[root] + 'maj7';
      score = 6;
    } else if (has3 && has7 && has10) {
      baseChord = getNoteNames()[root] + 'm7';
      score = 6;
    } else if (!hasAnyThird && has2 && has7) {
      baseChord = getNoteNames()[root] + 'sus2';
      score = 5;
    } else if (!hasAnyThird && has5 && has7) {
      baseChord = getNoteNames()[root] + 'sus4';
      score = 5;
    } else if (has6 && has3 && intervals.includes(10)) {
      baseChord = getNoteNames()[root] + 'm7-5';
      score = 5;
    } else if (has4 && has8) {
      baseChord = getNoteNames()[root] + 'aug';
      score = 5;
    } else if (has3 && has6) {
      baseChord = getNoteNames()[root] + 'dim';
      score = 5;
    } else if (has4 && has7) {
      baseChord = getNoteNames()[root];
      score = 4;
    } else if (has3 && has7) {
      baseChord = getNoteNames()[root] + 'm';
      score = 4;
    }

    // Degree表記に変換（拡張コードも反映）
    if (degreeCheckbox && degreeCheckbox.checked && diatonicChords.length === 7) {
      // diatonicChordsの中にベースコードが含まれていればDegree表記
      for (let i = 0; i < diatonicChords.length; i++) {
        if (baseChord.startsWith(diatonicChords[i])) {
          // 7thやmaj7など拡張部分を抽出
          const ext = baseChord.slice(diatonicChords[i].length);
          baseChord = degreeNames[i] + ext;
          break;
        }
      }
    }

    // スコアが最高なら更新
    if (score > bestScore) {
      bestChord = baseChord;
      bestScore = score;

      // テンションはdim/aug以外かつルートの1オクターブ上のみ許可
      if (
        bestChord !== '???' &&
        hasAnyThird &&
        !bestChord.includes('dim') &&
        !bestChord.includes('aug')
      ) {
        let tensions = [];

        const allowedTensions = noteNumbers.filter(
          (n) => n >= rootNote + 12 && n < rootNote + 24
        );

        for (const tensionNote of allowedTensions) {
          const interval = (tensionNote - rootNote) % 12;
          if (interval === 1) tensions.push('b9');
          else if (interval === 2) tensions.push('9');
          else if (interval === 3) tensions.push('#9');
          else if (interval === 6) tensions.push('#11');
          else if (interval === 8) tensions.push('b13');
          else if (interval === 9) tensions.push('13');
        }

        if (tensions.length > 0) {
          bestChord += '(' + tensions.join(', ') + ')';
        }
      }
    }
  }

  debugText += `\n🔍 判定結果: ${bestChord}\n`;
  logDebug(debugText);
  return bestChord;
}
// 表示更新予約関数
function scheduleDisplayUpdate() {
  clearTimeout(updateTimeout);
  updateTimeout = setTimeout(() => {
    if (pressedNotes.length === 0) {
      // ノート全部離れてる場合は最後のコードを表示
      if (lastChord) {
        chordElem.textContent = lastChord;
        chordElem.classList.remove('light');
        chordElem.classList.add('bold');
      } else {
        chordElem.textContent = '';
        chordElem.classList.remove('bold');
        chordElem.classList.add('light');
      }
    } else if (pressedNotes.length <= 2) {
      chordElem.textContent = pressedNotes.map(midiNoteToName).join(', ');
      chordElem.classList.remove('bold');
      chordElem.classList.add('light');
      lastChord = chordElem.textContent;
    } else {
      const chordName = detectChord(pressedNotes);
      chordElem.textContent = chordName;
      chordElem.classList.remove('light');
      chordElem.classList.add('bold');
      lastChord = chordName;
    }
  }, 50);
}

// MIDIメッセージ処理
function onMIDIMessage(msg) {
  const [status, noteNumber, velocity] = msg.data;
  if (status === 0x90 && velocity > 0) {
    if (!pressedNotes.includes(noteNumber)) {
      pressedNotes.push(noteNumber);
      pressedNotes.sort((a, b) => a - b);
    }
  } else if (status === 0x80 || (status === 0x90 && velocity === 0)) {
    pressedNotes = pressedNotes.filter(n => n !== noteNumber);
    pressedNotes.sort((a, b) => a - b);
  }

  scheduleDisplayUpdate();

  midiElem.textContent = pressedNotes.map(midiNoteToName).join(' ');
}

// MIDI入力切替関数
function selectMIDIInput(id, access) {
  if (currentInput) {
    currentInput.onmidimessage = null;
  }
  currentInput = access.inputs.get(id);
  if (currentInput) {
    currentInput.onmidimessage = onMIDIMessage;
    pressedNotes = [];
    chordElem.textContent = '';
    midiElem.textContent = '';
    localStorage.setItem('selectedMIDIInput', id);
  }
}

// MIDIアクセス取得＆UIセットアップ

// 12キーのセレクトボックスをセットアップ
const keyNames = [
  'C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B',
  'Am', 'Bbm', 'Bm', 'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'Gbm'
];

const keySelect = document.createElement('select');
keySelect.id = 'keySelect';
keySelect.style.margin = '10px';
keyNames.slice(0, 12).forEach(key => {
  const option = document.createElement('option');
  option.value = key;
  option.textContent = key;
  keySelect.appendChild(option);
});

document.body.insertBefore(keySelect, midiSelect);

// Degreeチェックボックスを追加
const degreeLabel = document.createElement('label');
degreeLabel.style.marginLeft = '16px';
degreeLabel.style.fontSize = '1.1em';
degreeLabel.style.cursor = 'pointer';
const degreeCheckbox = document.createElement('input');
degreeCheckbox.type = 'checkbox';
degreeCheckbox.id = 'degreeCheckbox';
degreeCheckbox.style.marginRight = '6px';
degreeLabel.appendChild(degreeCheckbox);
degreeLabel.appendChild(document.createTextNode('Degree'));


keySelect.parentNode.insertBefore(degreeLabel, keySelect.nextSibling);

// flatチェックボックスを追加
const flatLabel = document.createElement('label');
flatLabel.style.marginLeft = '16px';
flatLabel.style.fontSize = '1.1em';
flatLabel.style.cursor = 'pointer';
const flatCheckbox = document.createElement('input');
flatCheckbox.type = 'checkbox';
flatCheckbox.id = 'flatCheckbox';
flatCheckbox.style.marginRight = '6px';
flatLabel.appendChild(flatCheckbox);
flatLabel.appendChild(document.createTextNode('flat'));

degreeLabel.parentNode.insertBefore(flatLabel, degreeLabel.nextSibling);

// MIDIデバイスセレクトボックスは従来通り
navigator.requestMIDIAccess()
  .then(access => {
    midiSelect.innerHTML = '';

    access.inputs.forEach(input => {
      const option = document.createElement('option');
      option.value = input.id;
      option.textContent = input.name;
      midiSelect.appendChild(option);
    });

    const savedId = localStorage.getItem('selectedMIDIInput');
    let selectedInput = Array.from(access.inputs.values()).find(input => input.id === savedId);

    if (!selectedInput) {
      selectedInput = Array.from(access.inputs.values()).find(input => input.name.toLowerCase().includes("test"));
    }
    if (!selectedInput && midiSelect.options.length > 0) {
      selectedInput = Array.from(access.inputs.values())[0];
    }
    if (selectedInput) {
      midiSelect.value = selectedInput.id;
      selectMIDIInput(selectedInput.id, access);
    }
    midiSelect.addEventListener('change', () => {
      selectMIDIInput(midiSelect.value, access);
    });
  })
  .catch(err => {
    console.error('MIDIアクセス拒否', err);
  });