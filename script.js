// ── File name display ──────────────────────────────────────────────
document.getElementById('file').addEventListener('change', function (e) {
    const display = document.getElementById('file-name-display');
    display.textContent = e.target.files.length > 0 ? e.target.files[0].name : '';
});

// ── Key handler ────────────────────────────────────────────────────
function handleKeyPress(e) {
    if (e.key === 'Enter') sendMessage();
}

// ── Upload file & poll until indexing is done ──────────────────────
async function uploadFile() {
    const fileInput = document.getElementById('file');
    if (!fileInput.files.length) {
        alert('Please select a file first.');
        return;
    }

    const formData = new FormData();
    formData.append('file', fileInput.files[0]);

    // Disable the button while working
    const uploadBtn = document.getElementById('upload-btn');
    uploadBtn.disabled = true;
    uploadBtn.textContent = 'Uploading…';

    try {
        const res  = await fetch('/upload', { method: 'POST', body: formData });
        const data = await res.json();

        if (!res.ok) {
            addMessage(`❌ Upload error: ${data.error}`, 'bot');
            return;
        }

        addMessage(`📄 ${data.message}`, 'bot');
        uploadBtn.textContent = 'Indexing…';

        // Poll /status until ready or error
        await pollIndexStatus(uploadBtn);

    } catch (err) {
        addMessage(`❌ Upload failed: ${err}`, 'bot');
    } finally {
        uploadBtn.disabled = false;
        uploadBtn.textContent = 'Upload & Index';
    }
}

async function pollIndexStatus(btn) {
    return new Promise((resolve) => {
        const interval = setInterval(async () => {
            try {
                const res  = await fetch('/status');
                const data = await res.json();

                if (data.status === 'ready') {
                    clearInterval(interval);
                    addMessage('✅ Document indexed! You can now ask questions about it.', 'bot');
                    resolve();
                } else if (data.status === 'error') {
                    clearInterval(interval);
                    addMessage(`❌ Indexing failed: ${data.error}`, 'bot');
                    resolve();
                }
                // still "indexing" → keep polling
            } catch (e) {
                clearInterval(interval);
                addMessage('❌ Lost connection while indexing.', 'bot');
                resolve();
            }
        }, 2000); // poll every 2 seconds
    });
}

// ── Clear index ────────────────────────────────────────────────────
async function clearIndex() {
    const res  = await fetch('/clear', { method: 'POST' });
    const data = await res.json();
    document.getElementById('file').value = '';
    document.getElementById('file-name-display').textContent = '';
    addMessage(`🗑️ ${data.message}`, 'bot');
}

// ── Send chat message ──────────────────────────────────────────────
async function sendMessage() {
    const input = document.getElementById('message-input');
    const msg   = input.value.trim();
    if (!msg) return;

    addMessage(msg, 'user');
    input.value = '';

    // Show typing indicator
    const typingId = showTyping();

    try {
        const res  = await fetch('/chat', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({ message: msg })
        });
        const data = await res.json();
        removeTyping(typingId);

        if (res.ok) {
            addMessage(data.reply, 'bot');
            speakText(data.reply); // Read the bot's reply aloud
        } else {
            addMessage(`❌ Error: ${data.error || 'Server error'}`, 'bot');
        }
    } catch (err) {
        removeTyping(typingId);
        addMessage('❌ Could not reach the server.', 'bot');
    }
}

// ── Typing indicator ───────────────────────────────────────────────
function showTyping() {
    const id  = 'typing-' + Date.now();
    const container = document.getElementById('chat-container');

    const msgDiv    = document.createElement('div');
    msgDiv.id = id;
    msgDiv.classList.add('message', 'bot-message');

    const avatar = document.createElement('div');
    avatar.classList.add('avatar', 'bot-avatar');
    avatar.innerText = '🤖';

    const bubble = document.createElement('div');
    bubble.classList.add('bubble', 'typing-bubble');
    bubble.innerHTML = '<span></span><span></span><span></span>';

    msgDiv.appendChild(avatar);
    msgDiv.appendChild(bubble);
    container.appendChild(msgDiv);
    container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    return id;
}

function removeTyping(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
}



// ── Add message bubble ─────────────────────────────────────────────
function addMessage(text, sender) {
    const container = document.getElementById('chat-container');

    const msgDiv  = document.createElement('div');
    msgDiv.classList.add('message');

    const avatar  = document.createElement('div');
    avatar.classList.add('avatar');

    const bubble  = document.createElement('div');
    bubble.classList.add('bubble');
    bubble.innerText = text;

    if (sender === 'user') {
        msgDiv.classList.add('user-message');
        avatar.classList.add('user-avatar');
        avatar.innerText = '👤';
    } else {
        msgDiv.classList.add('bot-message');
        avatar.classList.add('bot-avatar');
        avatar.innerText = '🤖';
    }

    msgDiv.appendChild(avatar);
    msgDiv.appendChild(bubble);
    container.appendChild(msgDiv);
    container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
}

// ── Voice Input & Wake Word ──────────────────────────────────────────
let recognition;
let isRecording = false;

if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    
    recognition.onresult = function(event) {
        const input = document.getElementById('message-input');
        const inputArea = input.parentElement;
        
        for (let i = event.resultIndex; i < event.results.length; ++i) {
            let transcript = event.results[i][0].transcript;
            const isFinal = event.results[i].isFinal;

            console.log("Speech heard:", transcript, isFinal ? "(Final)" : "(Interim)");

            if (isFinal) {
                if (transcript.trim()) {
                    input.value = transcript.trim();
                    sendMessage();
                    inputArea.classList.remove('wake-word-highlight');
                }
            } else {
                if (transcript.trim()) {
                    input.value = transcript.trim();
                    input.placeholder = "Listening...";
                    inputArea.classList.add('wake-word-highlight');
                }
            }
        }
    };
    
    recognition.onend = function() {
        if (isRecording) {
            try { recognition.start(); } catch (e) {}
        }
    };
    
    recognition.onerror = function(event) {
        if (event.error === 'not-allowed') {
            const isSecure = window.isSecureContext || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
            let errorMsg = `❌ Microphone access denied.`;
            if (!isSecure) {
                errorMsg += ` This browser requires a secure context (HTTPS or localhost) for voice features.`;
            } else {
                errorMsg += ` Please check your browser's permission settings and Windows Privacy settings.`;
            }
            addMessage(errorMsg, 'bot');
            stopVoice();
        }
    };
}

function toggleVoice() {
    if (!recognition) {
        alert("Your browser does not support voice recognition.");
        return;
    }
    if (isRecording) stopVoice();
    else startVoice();
}

function startVoice(silent = false) {
    try {
        if (isRecording) return;
        recognition.start();
        isRecording = true;
        wakeWordTriggered = false;
        updateMicUI();
        if (!silent) addMessage("🎙️ Voice assistant active.", "bot");
    } catch (e) {
        console.log("Start error:", e);
    }
}

function stopVoice() {
    isRecording = false;
    try { recognition.stop(); } catch (e) {}
    updateMicUI();
    const input = document.getElementById('message-input');
    input.placeholder = "Type your message...";
    input.parentElement.classList.remove('wake-word-highlight');
}

function updateMicUI() {
    const micBtn = document.getElementById('mic-btn');
    if (!micBtn) return;
    if (isRecording) {
        micBtn.classList.add('recording');
        micBtn.title = "Assistant Active (Say 'Hey Smart')";
    } else {
        micBtn.classList.remove('recording');
        micBtn.title = "Voice Input";
    }
}

// ── Text-to-Speech (TTS) ───────────────────────────────────────────
let synth = window.speechSynthesis;
let currentUtterance = null;

function speakText(text) {
    if (!synth) return;
    
    // Stop any ongoing speech
    synth.cancel();
    
    // Clean text from markdown or emojis if necessary
    const cleanText = text.replace(/[*_#`]/g, '');
    
    currentUtterance = new SpeechSynthesisUtterance(cleanText);
    
    currentUtterance.onstart = () => updateTTSButton('playing');
    currentUtterance.onend = () => updateTTSButton('idle');
    currentUtterance.onerror = () => updateTTSButton('idle');
    currentUtterance.onpause = () => updateTTSButton('paused');
    currentUtterance.onresume = () => updateTTSButton('playing');
    
    synth.speak(currentUtterance);
}

function toggleTTS() {
    if (!synth) {
        alert("Text-to-speech not supported in this browser.");
        return;
    }
    
    if (synth.speaking) {
        if (synth.paused) {
            synth.resume();
        } else {
            synth.pause();
        }
    } else {
        // If not speaking, read the last bot message
        const botMessages = document.querySelectorAll('.bot-message .bubble');
        if (botMessages.length > 0) {
            const lastMsg = botMessages[botMessages.length - 1].innerText;
            if (lastMsg && !lastMsg.includes('span')) { // avoid typing indicator
                speakText(lastMsg);
            }
        }
    }
}

function updateTTSButton(state) {
    const btn = document.getElementById('tts-btn');
    if (!btn) return;
    
    if (state === 'playing') {
        // Pause icon
        btn.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>`;
        btn.classList.add('playing-tts');
    } else if (state === 'paused') {
        // Play icon
        btn.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>`;
        btn.classList.remove('playing-tts');
    } else {
        // Speaker icon (idle)
        btn.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>`;
        btn.classList.remove('playing-tts');
    }
}