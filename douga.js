// グローバル状態
const state = {
    mediaItems: [],
    textFrames: [],
    audioTracks: [],
    currentTime: 0,
    duration: 30,
    isPlaying: false,
    selectedItem: null,
    language: 'ja',
    masterVolume: 1,
    razorMode: false,
    draggingItem: null,
    audioContext: null,
    audioNodes: {}
};

const translations = {
    ja: { text: 'テキスト' },
    en: { text: 'Text' },
    zh: { text: '文本' },
    ko: { text: '텍스트' }
};

// 初期化
document.addEventListener('DOMContentLoaded', () => {
    initAudioContext();
    initEventListeners();
    renderTimeline();
    startAnimationLoop();
});

function initAudioContext() {
    state.audioContext = new (window.AudioContext || window.webkitAudioContext)();
}

function initEventListeners() {
    // ツールボタン
    document.getElementById('addMediaBtn').addEventListener('click', () => {
        document.getElementById('mediaInput').click();
    });
    
    document.getElementById('addTextBtn').addEventListener('click', addTextFrame);
    
    document.getElementById('addAudioBtn').addEventListener('click', () => {
        document.getElementById('audioInput').click();
    });
    
    // ファイル入力
    document.getElementById('mediaInput').addEventListener('change', handleMediaUpload);
    document.getElementById('audioInput').addEventListener('change', handleAudioUpload);
    
    // 再生コントロール
    document.getElementById('playBtn').addEventListener('click', togglePlay);
    document.getElementById('timeSlider').addEventListener('input', (e) => {
        state.currentTime = parseFloat(e.target.value);
        updatePlayhead();
    });
    
    // レーザー・ミキサー
    document.getElementById('razorBtn').addEventListener('click', toggleRazor);
    document.getElementById('mixerBtn').addEventListener('click', toggleMixer);
    
    // 言語切り替え
    document.querySelectorAll('.btn-lang').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.btn-lang').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            state.language = btn.dataset.lang;
            renderTimeline();
            updateProperties();
        });
    });
    
    // トラック折りたたみ
    document.querySelectorAll('.track-toggle').forEach(btn => {
        btn.addEventListener('click', function() {
            const trackItems = this.parentElement.querySelector('.track-items');
            const chevron = this.querySelector('.chevron');
            trackItems.classList.toggle('expanded');
            chevron.textContent = trackItems.classList.contains('expanded') ? '▲' : '▼';
        });
    });
    
    // タイムラインクリック
    document.getElementById('timelineContent').addEventListener('click', handleTimelineClick);
}

// メディアアップロード
function handleMediaUpload(e) {
    const files = e.target.files;
    Array.from(files).forEach(file => {
        const url = URL.createObjectURL(file);
        const type = file.type.startsWith('image/') ? 'image' : 'video';
        
        if (type === 'image') {
            const img = new Image();
            img.onload = () => {
                state.mediaItems.push({
                    id: Date.now() + Math.random(),
                    type,
                    name: file.name,
                    url,
                    image: img,
                    startTime: state.currentTime,
                    endTime: state.currentTime + 3
                });
                renderTimeline();
            };
            img.src = url;
        } else {
            const vid = document.createElement('video');
            vid.onloadedmetadata = () => {
                state.mediaItems.push({
                    id: Date.now() + Math.random(),
                    type,
                    name: file.name,
                    url,
                    video: vid,
                    startTime: state.currentTime,
                    endTime: state.currentTime + Math.min(vid.duration, 5)
                });
                renderTimeline();
            };
            vid.src = url;
            vid.load();
        }
    });
}

// オーディオアップロード
function handleAudioUpload(e) {
    const files = e.target.files;
    Array.from(files).forEach(file => {
        const url = URL.createObjectURL(file);
        const audio = new Audio(url);
        
        audio.onloadedmetadata = () => {
            state.audioTracks.push({
                id: Date.now() + Math.random(),
                name: file.name,
                url,
                audio,
                startTime: state.currentTime,
                endTime: state.currentTime + audio.duration,
                volume: 1,
                muted: false,
                solo: false,
                lowEQ: 0,
                midEQ: 0,
                highEQ: 0
            });
            renderTimeline();
            renderMixer();
        };
        audio.load();
    });
}

// テキストフレーム追加
function addTextFrame() {
    const newFrame = {
        id: Date.now(),
        translations: {
            ja: 'テキスト',
            en: 'Text',
            zh: '文本',
            ko: '텍스트'
        },
        x: 100,
        y: 100,
        width: 200,
        height: 60,
        startTime: state.currentTime,
        endTime: state.currentTime + 3,
        color: '#ffffff',
        bgColor: 'rgba(0, 0, 0, 0.7)',
        fontSize: 24
    };
    state.textFrames.push(newFrame);
    state.selectedItem = { type: 'text', data: newFrame };
    renderTimeline();
    updateProperties();
}

// タイムライン描画
function renderTimeline() {
    // タイムスケール
    const scale = document.getElementById('timelineScale');
    scale.innerHTML = '';
    for (let i = 0; i <= state.duration; i++) {
        const marker = document.createElement('div');
        marker.className = 'time-marker';
        marker.textContent = `${i}s`;
        scale.appendChild(marker);
    }
    
    // ビデオトラック
    const videoRow = document.getElementById('videoTrackRow');
    videoRow.innerHTML = '';
    state.mediaItems.forEach(item => {
        const clip = createClipElement(item, 'video');
        videoRow.appendChild(clip);
    });
    
    // テキストトラック
    const textRow = document.getElementById('textTrackRow');
    textRow.innerHTML = '';
    state.textFrames.forEach(frame => {
        const clip = createClipElement(frame, 'text');
        textRow.appendChild(clip);
    });
    
    // オーディオトラック
    const audioRow = document.getElementById('audioTrackRow');
    audioRow.innerHTML = '';
    state.audioTracks.forEach(track => {
        const clip = createClipElement(track, 'audio');
        audioRow.appendChild(clip);
    });
    
    // トラックラベル
    updateTrackLabels();
}

function createClipElement(item, type) {
    const clip = document.createElement('div');
    clip.className = `timeline-clip ${type}`;
    clip.style.left = `${item.startTime * 80}px`;
    clip.style.width = `${(item.endTime - item.startTime) * 80}px`;
    clip.draggable = !state.razorMode;
    
    if (state.selectedItem?.data?.id === item.id) {
        clip.classList.add('selected');
    }
    
    // アイコン
    const icon = document.createElement('span');
    if (type === 'video') {
        icon.textContent = item.type === 'image' ? '🖼️' : '🎬';
    } else if (type === 'text') {
        icon.textContent = '📝';
    } else {
        icon.textContent = '🎵';
    }
    clip.appendChild(icon);
    
    // 名前
    const name = document.createElement('span');
    if (type === 'text') {
        name.textContent = item.translations[state.language];
    } else {
        name.textContent = item.name;
    }
    clip.appendChild(name);
    
    // イベント
    clip.addEventListener('click', (e) => {
        e.stopPropagation();
        if (state.razorMode) {
            razorCut(item, type, e);
        } else {
            state.selectedItem = { type, data: item };
            renderTimeline();
            updateProperties();
        }
    });
    
    // ドラッグ
    clip.addEventListener('dragstart', (e) => {
        if (state.razorMode) return;
        state.draggingItem = { item, type };
        clip.classList.add('dragging');
    });
    
    clip.addEventListener('dragend', () => {
        clip.classList.remove('dragging');
        state.draggingItem = null;
    });
    
    return clip;
}

function updateTrackLabels() {
    // ビデオ
    const videoTracks = document.getElementById('videoTracks');
    videoTracks.innerHTML = '';
    state.mediaItems.forEach((item, idx) => {
        const div = document.createElement('div');
        div.className = 'track-item';
        div.textContent = item.name || `${item.type}_${idx + 1}`;
        videoTracks.appendChild(div);
    });
    
    // テキスト
    const textTracks = document.getElementById('textTracks');
    textTracks.innerHTML = '';
    state.textFrames.forEach((frame, idx) => {
        const div = document.createElement('div');
        div.className = 'track-item';
        div.textContent = frame.translations[state.language] || `テキスト_${idx + 1}`;
        textTracks.appendChild(div);
    });
    
    // オーディオ
    const audioTracks = document.getElementById('audioTracks');
    audioTracks.innerHTML = '';
    state.audioTracks.forEach(track => {
        const div = document.createElement('div');
        div.className = 'track-item';
        div.textContent = track.name;
        audioTracks.appendChild(div);
    });
}

// タイムラインクリック
function handleTimelineClick(e) {
    if (state.razorMode || state.draggingItem) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    state.currentTime = Math.max(0, Math.min(clickX / 80, state.duration));
    updatePlayhead();
}

// ドラッグドロップ（トラックでリスン）
document.querySelectorAll('.track-row').forEach(row => {
    row.addEventListener('dragover', (e) => {
        e.preventDefault();
    });
    
    row.addEventListener('drop', (e) => {
        e.preventDefault();
        if (!state.draggingItem) return;
        
        const targetType = row.dataset.type;
        const rect = row.getBoundingClientRect();
        const dropX = e.clientX - rect.left;
        const newStartTime = Math.max(0, dropX / 80);
        const duration = state.draggingItem.item.endTime - state.draggingItem.item.startTime;
        const newEndTime = newStartTime + duration;
        
        // 同じタイプにのみドロップ可能
        if ((state.draggingItem.type === 'media' && targetType === 'video') ||
            (state.draggingItem.type === 'text' && targetType === 'text') ||
            (state.draggingItem.type === 'audio' && targetType === 'audio')) {
            
            state.draggingItem.item.startTime = newStartTime;
            state.draggingItem.item.endTime = newEndTime;
            renderTimeline();
        }
    });
});

// レーザーカット
function razorCut(item, type, e) {
    const rect = e.target.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clipWidth = rect.width;
    const clickTime = item.startTime + (clickX / clipWidth) * (item.endTime - item.startTime);
    
    if (clickTime <= item.startTime || clickTime >= item.endTime) return;
    
    const part1 = { ...item, endTime: clickTime };
    const part2 = { ...item, id: Date.now() + Math.random(), startTime: clickTime };
    
    if (type === 'video') {
        const idx = state.mediaItems.findIndex(m => m.id === item.id);
        state.mediaItems.splice(idx, 1, part1, part2);
    } else if (type === 'text') {
        const idx = state.textFrames.findIndex(t => t.id === item.id);
        state.textFrames.splice(idx, 1, part1, part2);
    } else if (type === 'audio') {
        const idx = state.audioTracks.findIndex(a => a.id === item.id);
        state.audioTracks.splice(idx, 1, part1, part2);
    }
    
    renderTimeline();
}

// 再生
function togglePlay() {
    state.isPlaying = !state.isPlaying;
    document.getElementById('playBtn').textContent = state.isPlaying ? '⏸️' : '▶️';
}

let lastTime = 0;
function startAnimationLoop() {
    function loop(timestamp) {
        const delta = timestamp - lastTime;
        if (state.isPlaying && delta >= 100) {
            state.currentTime += 0.1;
            if (state.currentTime >= state.duration) {
                state.currentTime = 0;
                state.isPlaying = false;
                document.getElementById('playBtn').textContent = '▶️';
            }
            updatePlayhead();
            renderCanvas();
            lastTime = timestamp;
        }
        requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
}

function updatePlayhead() {
    document.getElementById('timeSlider').value = state.currentTime;
    document.getElementById('timeDisplay').textContent = 
        `${state.currentTime.toFixed(1)}s / ${state.duration.toFixed(1)}s`;
    document.getElementById('playhead').style.left = `${state.currentTime * 80}px`;
}

// Canvas描画
function renderCanvas() {
    const canvas = document.getElementById('previewCanvas');
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // メディア描画
    state.mediaItems.forEach(item => {
        if (state.currentTime >= item.startTime && state.currentTime <= item.endTime) {
            if (item.type === 'image' && item.image) {
                ctx.drawImage(item.image, 0, 0, 640, 360);
            } else if (item.type === 'video' && item.video) {
                ctx.drawImage(item.video, 0, 0, 640, 360);
            }
        }
    });
    
    // テキスト描画
    state.textFrames.forEach(frame => {
        if (state.currentTime >= frame.startTime && state.currentTime <= frame.endTime) {
            ctx.fillStyle = frame.bgColor;
            ctx.fillRect(frame.x, frame.y, frame.width, frame.height);
            ctx.fillStyle = frame.color;
            ctx.font = `${frame.fontSize}px Arial`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(frame.translations[state.language], frame.x + frame.width / 2, frame.y + frame.height / 2);
        }
    });
}

// レーザー・ミキサー切り替え
function toggleRazor() {
    state.razorMode = !state.razorMode;
    document.getElementById('razorBtn').classList.toggle('active');
    document.getElementById('razorStatus').style.display = state.razorMode ? 'block' : 'none';
    if (state.razorMode) state.selectedItem = null;
    renderTimeline();
    updateProperties();
}

function toggleMixer() {
    const panel = document.getElementById('mixerPanel');
    panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
    document.getElementById('mixerBtn').classList.toggle('active');
}

// ミキサー描画
function renderMixer() {
    const container = document.getElementById('mixerTracks');
    container.innerHTML = '';
    
    state.audioTracks.forEach(track => {
        const div = document.createElement('div');
        div.className = 'mixer-track';
        div.innerHTML = `
            <div class="mixer-track-name">
                <span>${track.name}</span>
                <button onclick="deleteAudioTrack('${track.id}')">🗑️</button>
            </div>
            <div class="mixer-controls">
                <div class="mixer-control">
                    <span>音量</span>
                    <span>${Math.round(track.volume * 100)}%</span>
                </div>
                <input type="range" min="0" max="1" step="0.01" value="${track.volume}" 
                    onchange="updateTrackVolume('${track.id}', this.value)">
                    
                <div class="mixer-control">
                    <span>低音</span>
                    <span>${track.lowEQ > 0 ? '+' : ''}${track.lowEQ.toFixed(1)}dB</span>
                </div>
                <input type="range" min="-12" max="12" step="0.5" value="${track.lowEQ}"
                    onchange="updateTrackEQ('${track.id}', 'lowEQ', this.value)">
                    
                <div class="mixer-control">
                    <span>中音</span>
                    <span>${track.midEQ > 0 ? '+' : ''}${track.midEQ.toFixed(1)}dB</span>
                </div>
                <input type="range" min="-12" max="12" step="0.5" value="${track.midEQ}"
                    onchange="updateTrackEQ('${track.id}', 'midEQ', this.value)">
                    
                <div class="mixer-control">
                    <span>高音</span>
                    <span>${track.highEQ > 0 ? '+' : ''}${track.highEQ.toFixed(1)}dB</span>
                </div>
                <input type="range" min="-12" max="12" step="0.5" value="${track.highEQ}"
                    onchange="updateTrackEQ('${track.id}', 'highEQ', this.value)">
            </div>
            <div class="mixer-buttons">
                <button class="mixer-btn ${track.muted ? 'active' : ''}" onclick="toggleMute('${track.id}')">
                    ${track.muted ? '🔇' : '🔊'} ミュート
                </button>
                <button class="mixer-btn solo ${track.solo ? 'active' : ''}" onclick="toggleSolo('${track.id}')">
                    ソロ
                </button>
            </div>
        `;
        container.appendChild(div);
    });
}

// オーディオコントロール
function updateTrackVolume(id, value) {
    const track = state.audioTracks.find(t => t.id == id);
    if (track) {
        track.volume = parseFloat(value);
        renderMixer();
    }
}

function updateTrackEQ(id, eqType, value) {
    const track = state.audioTracks.find(t => t.id == id);
    if (track) {
        track[eqType] = parseFloat(value);
        renderMixer();
    }
}

function toggleMute(id) {
    const track = state.audioTracks.find(t => t.id == id);
    if (track) {
        track.muted = !track.muted;
        renderMixer();
    }
}

function toggleSolo(id) {
    const track = state.audioTracks.find(t => t.id == id);
    if (track) {
        track.solo = !track.solo;
        renderMixer();
    }
}

function deleteAudioTrack(id) {
    state.audioTracks = state.audioTracks.filter(t => t.id != id);
    renderTimeline();
    renderMixer();
}

// プロパティ更新
function updateProperties() {
    const content = document.getElementById('propertiesContent');
    
    if (!state.selectedItem || state.razorMode) {
        content.innerHTML = state.razorMode ? 
            '<p class="empty-message">⚠️ レーザーモード中は編集できません</p>' :
            '<p class="empty-message">アイテムを選択してください</p>';
        return;
    }
    
    const item = state.selectedItem.data;
    
    if (state.selectedItem.type === 'text') {
        content.innerHTML = `
            <div class="property-group">
                <label>日本語</label>
                <input type="text" value="${item.translations.ja}" 
                    onchange="updateText('${item.id}', 'ja', this.value)">
            </div>
            <div class="property-group">
                <label>English</label>
                <input type="text" value="${item.translations.en}"
                    onchange="updateText('${item.id}', 'en', this.value)">
            </div>
            <div class="property-group">
                <label>中文</label>
                <input type="text" value="${item.translations.zh}"
                    onchange="updateText('${item.id}', 'zh', this.value)">
            </div>
            <div class="property-group">
                <label>한국어</label>
                <input type="text" value="${item.translations.ko}"
                    onchange="updateText('${item.id}', 'ko', this.value)">
            </div>
            <div class="property-group">
                <label>フォントサイズ</label>
                <input type="number" value="${item.fontSize}"
                    onchange="updateTextSize('${item.id}', this.value)">
            </div>
            <div class="property-info">
                開始: ${item.startTime.toFixed(1)}s<br>
                終了: ${item.endTime.toFixed(1)}s
            </div>
            <button class="btn-delete" onclick="deleteItem('${item.id}', 'text')">🗑️ 削除</button>
        `;
    } else {
        content.innerHTML = `
            <div class="property-info">
                名前: ${item.name}<br>
                開始: ${item.startTime.toFixed(1)}s<br>
                終了: ${item.endTime.toFixed(1)}s<br>
                長さ: ${(item.endTime - item.startTime).toFixed(1)}s
            </div>
            <button class="btn-delete" onclick="deleteItem('${item.id}', '${state.selectedItem.type}')">🗑️ 削除</button>
        `;
    }
}

// テキスト更新
function updateText(id, lang, value) {
    const frame = state.textFrames.find(f => f.id == id);
    if (frame) {
        frame.translations[lang] = value;
        renderTimeline();
    }
}

function updateTextSize(id, value) {
    const frame = state.textFrames.find(f => f.id == id);
    if (frame) {
        frame.fontSize = parseInt(value);
        renderCanvas();
    }
}

// アイテム削除
function deleteItem(id, type) {
    if (type === 'text') {
        state.textFrames = state.textFrames.filter(f => f.id != id);
    } else if (type === 'audio') {
        state.audioTracks = state.audioTracks.filter(a => a.id != id);
    } else {
        state.mediaItems = state.mediaItems.filter(m => m.id != id);
    }
    state.selectedItem = null;
    renderTimeline();
    renderMixer();
    updateProperties();
}

// マスターボリューム
document.getElementById('masterVolume').addEventListener('input', (e) => {
    state.masterVolume = parseFloat(e.target.value);
    document.getElementById('masterVolumeValue').textContent = 
        Math.round(state.masterVolume * 100) + '%';
});

// 初期描画
renderCanvas();