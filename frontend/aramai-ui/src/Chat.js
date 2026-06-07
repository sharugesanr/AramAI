import React, { useState, useRef, useEffect, useCallback } from 'react';
import axios from 'axios';
import ReactMarkdown from 'react-markdown';
import './Chat.css';

function Chat({ user, onLogout, theme, toggleTheme, isLoggedIn }) {
  const [messages, setMessages] = useState([
    {
      id: 0,
      role: 'assistant',
      content: (!user || user?.name === 'Guest')
  ? 'வணக்கம்! Hello! I am AramAI, your Indian legal assistant. Ask me any legal question in English or Tamil.'
  : `வணக்கம் ${user.name}! Hello! I am AramAI. Ask me any legal question in English or Tamil.`,
    }
  ]);

  //complaint state starts
  const [showComplaintForm, setShowComplaintForm] = useState(false);
const [complaintData, setComplaintData] = useState({
  complainant_name: '',
  complainant_address: '',
  opponent_name: '',
  opponent_address: ''
});
const [complaintText, setComplaintText] = useState('');
const [complaintLang, setComplaintLang] = useState('english');
const [generatingComplaint, setGeneratingComplaint] = useState(false);
const [lastLegalContext, setLastLegalContext] = useState('');
  //compaint state ends
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [typing, setTyping] = useState('');
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState(null);
  const [feedback, setFeedback] = useState({});
  const [copied, setCopied] = useState({});
  const [showUserMenu, setShowUserMenu] = useState(false);

  const bottomRef = useRef(null);
  const recognitionRef = useRef(null);
  const synthRef = useRef(window.speechSynthesis);
  const msgIdRef = useRef(1);
  const inputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typing]);

  // Detect language from text
  const detectLanguage = (text) => {
    const tamilPattern = /[\u0B80-\u0BFF]/;
    return tamilPattern.test(text) ? 'tamil' : 'english';
  };

  // Clean markdown for speech
  const cleanForSpeech = (text) => {
    return text
      .replace(/\*\*|__|\*|_/g, '')
      .replace(/#{1,6}\s/g, '')
      .replace(/\n+/g, '. ')
      .slice(0, 600);
  };

  // Speak a message
  // Sarvam Text to Speech - proper Tamil voice
const speakMessage = async (text, msgId) => {
  if (speakingId === msgId) {
    window.currentAudio?.pause();
    window.currentAudio = null;
    setSpeakingId(null);
    return;
  }

  setSpeakingId(msgId);
  const lang = detectLanguage(text);

  try {
    const response = await fetch('http://127.0.0.1:8000/sarvam-tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language: lang })
    });

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    // Queue system — play chunks in order
    const audioQueue = [];
    let isPlaying = false;

    const playNext = () => {
      if (audioQueue.length === 0) {
        isPlaying = false;
        return;
      }
      isPlaying = true;
      const b64 = audioQueue.shift();
      const audio = new Audio(`data:audio/wav;base64,${b64}`);
      window.currentAudio = audio;
      audio.onended = () => {
        playNext();
        if (audioQueue.length === 0 && !isPlaying) {
          setSpeakingId(null);
        }
      };
      audio.onerror = () => {
        playNext();
      };
      audio.play();
    };

    // Read streaming chunks
    let buffer = '';
    let done = false;

    while (!done) {
      const { value, done: streamDone } = await reader.read();
      done = streamDone;

      if (value) {
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop(); // keep incomplete line

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const data = JSON.parse(line);
            if (data.audio) {
              audioQueue.push(data.audio);
              if (!isPlaying) playNext();
            }
          } catch (e) {
            console.error('Parse error:', e);
          }
        }
      }
    }

    // Handle any remaining buffer
    if (buffer.trim()) {
      try {
        const data = JSON.parse(buffer);
        if (data.audio) {
          audioQueue.push(data.audio);
          if (!isPlaying) playNext();
        }
      } catch (e) {}
    }

    // Wait for queue to finish then clear speaking state
    const checkDone = setInterval(() => {
      if (audioQueue.length === 0 && !isPlaying) {
        setSpeakingId(null);
        clearInterval(checkDone);
      }
    }, 500);

  } catch (err) {
    console.error('TTS error:', err);
    setSpeakingId(null);
  }
};

  // Copy message
  const copyMessage = (text, msgId) => {
    const clean = text
      .replace(/\*\*/g, '')
      .replace(/\*/g, '')
      .replace(/#{1,6}\s/g, '');
    navigator.clipboard.writeText(clean).then(() => {
      setCopied(prev => ({ ...prev, [msgId]: true }));
      setTimeout(() => setCopied(prev => ({ ...prev, [msgId]: false })), 2000);
    });
  };

  // Typing animation
  const typeMessage = (text, onDone) => {
    let i = 0;
    setTyping('');
    const interval = setInterval(() => {
      if (i < text.length) {
        setTyping(prev => prev + text[i]);
        i++;
      } else {
        clearInterval(interval);
        onDone(text);
      }
    }, 8);
  };

  // Send message
  const sendMessage = useCallback(async () => {
    if (!input.trim() || loading) return;
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
    }

    const userMessage = input.trim();
    setInput('');
    setLoading(true);

    const language = detectLanguage(userMessage);
    const userId = msgIdRef.current++;

    setMessages(prev => [
      ...prev,
      { id: userId, role: 'user', content: userMessage }
    ]);

    try {
      const response = await axios.post('http://127.0.0.1:8000/chat', {
        message: userMessage,
        language: language
      });

      const answer = response.data.answer;
      const assistantId = msgIdRef.current++;

      typeMessage(answer, (fullText) => {
        setTyping('');
        setMessages(prev => [
          ...prev,
          { id: assistantId, role: 'assistant', content: fullText }
        ]);
        setLoading(false);


        // Save context for complaint drafting
setLastLegalContext(userMessage);


      });

    } catch {
      setMessages(prev => [
        ...prev,
        {
          id: msgIdRef.current++,
          role: 'assistant',
          content: 'Sorry, something went wrong. Please make sure the backend is running.'
        }
      ]);
      setLoading(false);
    }
  }, [input, loading, listening]);

  // Handle Enter key
  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  // Voice input
  // Voice recording and Sarvam STT


const startListening = (lang) => {
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    alert('Please use Google Chrome for voice input.');
    return;
  }

  if (recognitionRef.current) {
    recognitionRef.current.abort();
    recognitionRef.current = null;
  }

  const recognition = new SpeechRecognition();
  recognitionRef.current = recognition;

  recognition.lang = lang === 'tamil' ? 'ta-IN' : 'en-IN';
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  let finalTranscript = '';

  recognition.onstart = () => {
    setListening(lang);
    setInput('');
    finalTranscript = '';
  };

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const transcript = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalTranscript += transcript;
      } else {
        interim += transcript;
      }
    }
    setInput(finalTranscript + interim);
  };

  recognition.onspeechend = () => {
    recognition.stop();
  };

  recognition.onerror = (e) => {
    setListening(false);
    if (e.error === 'not-allowed') {
      alert('Microphone blocked. Please allow microphone access in Chrome settings.');
    } else if (e.error === 'no-speech') {
      setListening(false);
    }
  };

  recognition.onend = () => {
    setListening(false);
  };

  recognition.start();
};

const stopListening = () => {
  if (recognitionRef.current) {
    recognitionRef.current.stop();
    recognitionRef.current = null;
  }
  setListening(false);
};

  // Regenerate last answer
  const regenerate = () => {
    const userMsgs = messages.filter(m => m.role === 'user');
    if (userMsgs.length === 0) return;
    const last = userMsgs[userMsgs.length - 1].content;
    setInput(last);
    setTimeout(() => inputRef.current?.focus(), 100);
  };

  // Reset chat
  const resetChat = async () => {
    try { await axios.delete('http://127.0.0.1:8000/reset'); } catch {}
    synthRef.current.cancel();
    setSpeakingId(null);
    setMessages([{
      id: 0,
      role: 'assistant',
      content: 'வணக்கம்! Hello! I am AramAI. How can I help you today?'
    }]);
    setFeedback({});
    msgIdRef.current = 1;
  };

  return (
    <div className="chat-page">
      {/* Header */}
      <header className="chat-header">
        <div className="header-left">
          <div className="header-logo">A</div>
          <div>
            <h1>AramAI</h1>
            <span>Indian Legal Assistant</span>
          </div>
        </div>

        <div className="header-right">
          {/* New chat */}
          <button className="icon-btn" onClick={resetChat} title="New chat">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 5v14M5 12h14"/>
            </svg>
          </button>

          {/* Theme toggle */}
          <button className="icon-btn" onClick={toggleTheme} title="Toggle theme">
            {theme === 'light'
              ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>
              : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
            }
          </button>

          {/* User menu */}
          <div className="user-menu-wrap">
            <button
              className="user-avatar"
              onClick={() => setShowUserMenu(p => !p)}
              title={user?.name}
            >
              {user?.name?.[0]?.toUpperCase() || 'G'}
            </button>
            {showUserMenu && (
              <div className="user-dropdown">
                <p className="user-name">{user?.name}</p>
                <p className="user-sub">{user?.username === 'guest' ? 'Guest user' : user?.username}</p>
                <hr />
                {user?.username === 'guest'
                  ? <button onClick={() => { setShowUserMenu(false); window.location.href = '/login'; }}>Sign In</button>
                  : <button onClick={() => { setShowUserMenu(false); onLogout(); }}>Sign Out</button>
                }
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Chat messages */}
      <main className="chat-main">
        <div className="messages-wrap">
          {messages.map((msg) => (
            <div key={msg.id} className={`msg-row ${msg.role}`}>
              {msg.role === 'assistant' && (
                <div className="bot-avatar">A</div>
              )}
              <div className="msg-content">
                <div className={`bubble ${msg.role}`}>
                  <ReactMarkdown>{msg.content}</ReactMarkdown>
                </div>

                {/* Action buttons — only for assistant */}
                {msg.role === 'assistant' && (
                  <div className="msg-actions">
                    {/* Thumbs up */}
                    <button
                      className={`action-btn ${feedback[msg.id] === 'up' ? 'active-green' : ''}`}
                      onClick={() => setFeedback(p => ({ ...p, [msg.id]: 'up' }))}
                      title="Good response"
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill={feedback[msg.id] === 'up' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
                        <path d="M14 9V5a3 3 0 00-3-3l-4 9v11h11.28a2 2 0 002-1.7l1.38-9a2 2 0 00-2-2.3H14z"/>
                        <path d="M7 22H4a2 2 0 01-2-2v-7a2 2 0 012-2h3"/>
                      </svg>
                    </button>

                    {/* Thumbs down */}
                    <button
                      className={`action-btn ${feedback[msg.id] === 'down' ? 'active-red' : ''}`}
                      onClick={() => setFeedback(p => ({ ...p, [msg.id]: 'down' }))}
                      title="Bad response"
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill={feedback[msg.id] === 'down' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
                        <path d="M10 15v4a3 3 0 003 3l4-9V2H5.72a2 2 0 00-2 1.7l-1.38 9a2 2 0 002 2.3H10z"/>
                        <path d="M17 2h2.67A2.31 2.31 0 0122 4v7a2.31 2.31 0 01-2.33 2H17"/>
                      </svg>
                    </button>

                    {/* Copy */}
                    <button
                      className={`action-btn ${copied[msg.id] ? 'active-green' : ''}`}
                      onClick={() => copyMessage(msg.content, msg.id)}
                      title="Copy response"
                    >
                      {copied[msg.id]
                        ? <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 6 9 17 4 12"/></svg>
                        : <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
                      }
                    </button>

                    {/* Speak */}
                    <button
                      className={`action-btn ${speakingId === msg.id ? 'active-blue' : ''}`}
                      onClick={() => speakMessage(msg.content, msg.id)}
                      title={speakingId === msg.id ? 'Stop speaking' : 'Read aloud'}
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
                        {speakingId === msg.id
                          ? <><line x1="23" y1="9" x2="23" y2="15"/><line x1="19" y1="7" x2="19" y2="17"/></>
                          : <path d="M19.07 4.93a10 10 0 010 14.14M15.54 8.46a5 5 0 010 7.07"/>
                        }
                      </svg>
                    </button>

                    {/* Regenerate */}
                    <button
                      className="action-btn"
                      onClick={regenerate}
                      title="Regenerate response"
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="1 4 1 10 7 10"/>
                        <path d="M3.51 15a9 9 0 102.13-9.36L1 10"/>
                      </svg>
                    </button>

                    {/* Draft button  */}
                    {/* Draft complaint English */}
<button
  className="action-btn draft-btn"
  onClick={() => {
    setComplaintLang('english');
    setShowComplaintForm(true);
    setComplaintText('');
  }}
  title="Draft complaint letter in English"
>
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/>
    <polyline points="14 2 14 8 20 8"/>
    <line x1="16" y1="13" x2="8" y2="13"/>
    <line x1="16" y1="17" x2="8" y2="17"/>
    <polyline points="10 9 9 9 8 9"/>
  </svg>
  <span style={{fontSize:'9px', marginLeft:'2px'}}>EN</span>
</button>

{/* Draft complaint Tamil */}
<button
  className="action-btn draft-btn"
  onClick={() => {
    setComplaintLang('tamil');
    setShowComplaintForm(true);
    setComplaintText('');
  }}
  title="தமிழில் புகார் கடிதம் எழுது"
>
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/>
    <polyline points="14 2 14 8 20 8"/>
    <line x1="16" y1="13" x2="8" y2="13"/>
    <line x1="16" y1="17" x2="8" y2="17"/>
    <polyline points="10 9 9 9 8 9"/>
  </svg>
  <span style={{fontSize:'9px', marginLeft:'2px'}}>த</span>
</button>
                    {/* Draft button  */}

                  </div>
                )}
              </div>
            </div>
          ))}

          {/* Typing animation */}
          {typing && (
            <div className="msg-row assistant">
              <div className="bot-avatar">A</div>
              <div className="msg-content">
                <div className="bubble assistant">
                  <ReactMarkdown>{typing}</ReactMarkdown>
                  <span className="cursor">▋</span>
                </div>
              </div>
            </div>
          )}

          {/* Loading dots */}
          {loading && !typing && (
            <div className="msg-row assistant">
              <div className="bot-avatar">A</div>
              <div className="msg-content">
                <div className="bubble assistant loading-bubble">
                  <span/><span/><span/>
                </div>
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </main>

      {/* Listening bar */}
      {listening && (
  <div className="listening-bar">
    <span className="listen-dot"/>
    {listening === 'tamil'
      ? 'தமிழில் பேசுங்கள்... முடிந்ததும் Send அழுத்துங்கள்'
      : 'Listening in English... press Send when done'
    }
  </div>
)}

      {/* Input area */}
      <footer className="chat-footer">
        <div className="input-wrap">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Message AramAI..."
            rows={1}
            disabled={loading}
            className={listening ? 'listening' : ''}
          />

          <div className="input-btns">
            {/* English mic */}
<button
  className={`mic-btn-lang ${listening === 'english' ? 'active' : ''}`}
  onClick={() => listening ? stopListening() : startListening('english')}
  disabled={loading}
  title="Speak in English"
>
  {listening === 'english'
    ? <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
        <rect x="6" y="6" width="12" height="12" rx="2"/>
      </svg>
    : <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/>
        <path d="M19 10v2a7 7 0 01-14 0v-2"/>
        <line x1="12" y1="19" x2="12" y2="23"/>
        <line x1="8" y1="23" x2="16" y2="23"/>
      </svg>
  }
  <span>EN</span>
</button>

{/* Tamil mic */}
<button
  className={`mic-btn-lang tamil ${listening === 'tamil' ? 'active' : ''}`}
  onClick={() => listening ? stopListening() : startListening('tamil')}
  disabled={loading}
  title="தமிழில் பேசுங்கள்"
>
  {listening === 'tamil'
    ? <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
        <rect x="6" y="6" width="12" height="12" rx="2"/>
      </svg>
    : <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/>
        <path d="M19 10v2a7 7 0 01-14 0v-2"/>
        <line x1="12" y1="19" x2="12" y2="23"/>
        <line x1="8" y1="23" x2="16" y2="23"/>
      </svg>
  }
  <span>தமிழ்</span>
</button>

            {/* Send button */}
            <button
              className="send-btn"
              onClick={sendMessage}
              disabled={loading || !input.trim()}
              title="Send message"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="22" y1="2" x2="11" y2="13"/>
                <polygon points="22 2 15 22 11 13 2 9 22 2"/>
              </svg>
            </button>
          </div>
        </div>

        <p className="footer-note">
          AramAI provides legal information only, not legal advice. Consult a lawyer for your specific case.
        </p>
      </footer>

{/*Now add the complaint modal at the very end of the return JSX, just before the closing </div> of the main app: */}






{/* Complaint Drafting Modal */}
{showComplaintForm && (
  <div className="complaint-overlay">
    <div className="complaint-modal">
      <div className="complaint-header">
        <h2>{complaintLang === 'tamil' ? 'புகார் கடிதம் உருவாக்கு' : 'Draft Complaint Letter'}</h2>
        <button className="close-btn" onClick={() => {
          setShowComplaintForm(false);
          setComplaintText('');
        }}>✕</button>
      </div>

      {!complaintText ? (
        <div className="complaint-form">
          <p className="complaint-hint">
            {complaintLang === 'tamil'
              ? 'உங்கள் விவரங்களை நிரப்பவும் — AramAI அதிகாரப்பூர்வ புகார் கடிதம் உருவாக்கும்'
              : 'Fill your details — AramAI will generate a formal complaint letter'
            }
          </p>

          <div className="form-row">
            <label>{complaintLang === 'tamil' ? 'உங்கள் பெயர்' : 'Your Name'}</label>
            <input
              type="text"
              placeholder={complaintLang === 'tamil' ? 'உங்கள் முழு பெயர்' : 'Your full name'}
              value={complaintData.complainant_name}
              onChange={e => setComplaintData(p => ({...p, complainant_name: e.target.value}))}
            />
          </div>

          <div className="form-row">
            <label>{complaintLang === 'tamil' ? 'உங்கள் முகவரி' : 'Your Address'}</label>
            <textarea
              rows={2}
              placeholder={complaintLang === 'tamil' ? 'முழு முகவரி' : 'Full address'}
              value={complaintData.complainant_address}
              onChange={e => setComplaintData(p => ({...p, complainant_address: e.target.value}))}
            />
          </div>

          <div className="form-row">
            <label>{complaintLang === 'tamil' ? 'எதிராளி பெயர்' : 'Opponent Name'}</label>
            <input
              type="text"
              placeholder={complaintLang === 'tamil' ? 'எதிராளியின் பெயர்' : 'Name of the person you are complaining against'}
              value={complaintData.opponent_name}
              onChange={e => setComplaintData(p => ({...p, opponent_name: e.target.value}))}
            />
          </div>

          <div className="form-row">
            <label>{complaintLang === 'tamil' ? 'எதிராளி முகவரி' : 'Opponent Address'}</label>
            <textarea
              rows={2}
              placeholder={complaintLang === 'tamil' ? 'எதிராளியின் முகவரி' : 'Opponent address if known'}
              value={complaintData.opponent_address}
              onChange={e => setComplaintData(p => ({...p, opponent_address: e.target.value}))}
            />
          </div>

          <button
            className="generate-btn"
            disabled={generatingComplaint || !complaintData.complainant_name}
            onClick={async () => {
              setGeneratingComplaint(true);
              try {
                const res = await axios.post('http://127.0.0.1:8000/draft-complaint', {
                  case_summary: lastLegalContext,
                  complainant_name: complaintData.complainant_name,
                  complainant_address: complaintData.complainant_address,
                  opponent_name: complaintData.opponent_name,
                  opponent_address: complaintData.opponent_address,
                  language: complaintLang
                });
                setComplaintText(res.data.complaint);
              } catch (err) {
                console.error(err);
              }
              setGeneratingComplaint(false);
            }}
          >
            {generatingComplaint
              ? (complaintLang === 'tamil' ? 'உருவாக்குகிறோம்...' : 'Generating...')
              : (complaintLang === 'tamil' ? 'புகார் கடிதம் உருவாக்கு' : 'Generate Complaint')
            }
          </button>
        </div>
      ) : (
        <div className="complaint-result">
          <div className="complaint-actions-top">
            <button className="back-btn" onClick={() => setComplaintText('')}>
              ← {complaintLang === 'tamil' ? 'திரும்பு' : 'Back'}
            </button>
            <div style={{display:'flex', gap:'8px'}}>
              <button className="copy-complaint-btn" onClick={() => {
                navigator.clipboard.writeText(complaintText);
              }}>
                📋 {complaintLang === 'tamil' ? 'நகலெடு' : 'Copy'}
              </button>
              <button className="pdf-btn" onClick={async () => {
                try {
                  const res = await axios.post(
                    'http://127.0.0.1:8000/download-complaint-pdf',
                    {
                      case_summary: lastLegalContext,
                      complainant_name: complaintData.complainant_name,
                      complainant_address: complaintData.complainant_address,
                      opponent_name: complaintData.opponent_name,
                      opponent_address: complaintData.opponent_address,
                      language: complaintLang
                    },
                    { responseType: 'blob' }
                  );
                  const url = window.URL.createObjectURL(new Blob([res.data]));
                  const link = document.createElement('a');
                  link.href = url;
                  link.setAttribute('download', 'AramAI_Complaint.pdf');
                  document.body.appendChild(link);
                  link.click();
                  link.remove();
                } catch (err) {
                  console.error(err);
                }
              }}>
                📄 {complaintLang === 'tamil' ? 'PDF இறக்கு' : 'Download PDF'}
              </button>
            </div>
          </div>
          <div className="complaint-text">
            <pre>{complaintText}</pre>
          </div>
        </div>
      )}
    </div>
  </div>
)}








{/*Now add the complaint modal at the very end of the return JSX, just before the closing </div> of the main app: */}

    </div>
  );
}

export default Chat;