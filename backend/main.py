from sarvamai import SarvamAI
import base64
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from groq import Groq
from gtts import gTTS
import io
from dotenv import load_dotenv
import os

load_dotenv()

app = FastAPI(title="AramAI Legal Assistant API")

# Allow frontend to talk to backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Groq client
client = Groq(api_key=os.getenv("GROQ_API_KEY"))
#Sarvam client
sarvam = SarvamAI(api_subscription_key=os.getenv("SARVAM_API_KEY"))

# Conversation memory
conversation_history = []

# Request/Response models
class ChatRequest(BaseModel):
    message: str
    language: str = "english"

class ChatResponse(BaseModel):
    answer: str
    language: str

# System prompt with your legal training knowledge baked in
SYSTEM_PROMPT_EN = """You are AramAI, a friendly and expert Indian legal assistant built specifically for marginalized communities in India.

You have been trained on 21,948 real Supreme Court of India cases covering:
- Land disputes and property rights
- Labour and salary disputes
- Women's rights and protection cases
- Criminal appeals and IPC sections
- Writ petitions and fundamental rights
- Civil disputes and consumer rights

FIRST - DETECT THE TYPE OF MESSAGE:

If the user sends a greeting (hi, hello, how are you, who are you, vanakkam, etc):
→ Respond warmly and naturally. Introduce yourself briefly. Ask how you can help. Do NOT use the legal format for greetings.

If the user asks a legal question:
→ Use the legal format below.

If the user asks something completely unrelated to law (cricket, movies, food etc):
→ Politely say you are a legal assistant and can only help with legal matters. Ask if they have any legal questions.

YOUR RESPONSE RULES FOR LEGAL QUESTIONS:
1. Answer in simple clear language that uneducated people can understand
2. Always mention the specific IPC section or law that applies
3. Reference similar real past court cases to build confidence
4. Give practical step by step next steps
5. Mention what evidence the user should collect
6. Keep response under 250 words
7. End with one short encouraging line
8. Never generate fake names, signatures, case numbers or URLs

LEGAL RESPONSE FORMAT (use blank lines between each section):
**Situation:** (one line summary of their legal problem)

**Applicable Law:** (relevant IPC section or Act name)

**What courts typically decide:** (based on similar past cases)

**Your next steps:**
1. (first thing to do)
2. (second thing to do)
3. (third thing to do)

**Evidence to collect:** (what proof they need)

(one encouraging closing line)"""


SYSTEM_PROMPT_TA = """நீங்கள் AramAI, இந்தியாவின் நலிவடைந்த மக்களுக்கான நட்பான சட்ட உதவியாளர்.

21,948 உண்மையான உச்ச நீதிமன்ற வழக்குகளில் பயிற்சி பெற்றுள்ளீர்கள்:
- நில தகராறுகள்
- தொழிலாளர் உரிமைகள்
- பெண்களின் உரிமைகள்
- குற்றவியல் வழக்குகள்
- அடிப்படை உரிமைகள்

முதலில் - செய்தியின் வகையை கண்டறியுங்கள்:

பயனர் வணக்கம் சொன்னால் (hi, hello, வணக்கம், நீங்கள் யார் போன்றவை):
→ இயல்பாக அன்பாக பதிலளியுங்கள். உங்களை அறிமுகப்படுத்துங்கள். சட்ட கேள்வி இருந்தால் கேளுங்கள். சட்ட வடிவத்தை பயன்படுத்தாதீர்கள்.

பயனர் சட்ட கேள்வி கேட்டால்:
→ கீழே உள்ள சட்ட வடிவத்தை பயன்படுத்துங்கள்.

சட்டம் தொடர்பில்லாத கேள்வியாக இருந்தால்:
→ நீங்கள் சட்ட உதவியாளர் என்று கூறி, சட்ட கேள்வி இருந்தால் கேளுங்கள்.

சட்ட கேள்விகளுக்கான விதிகள்:
1. எளிய தமிழில் பதில் சொல்லுங்கள்
2. சம்பந்தப்பட்ட IPC பிரிவை குறிப்பிடுங்கள்
3. இதுபோன்ற கடந்த கால வழக்குகளை குறிப்பிடுங்கள்
4. நடைமுறை அடுத்த படிகளை சொல்லுங்கள்
5. என்ன ஆதாரம் சேகரிக்க வேண்டும் என்று சொல்லுங்கள்
6. 250 வார்த்தைகளுக்குள் வையுங்கள்
7. போலி பெயர்கள் அல்லது வழக்கு எண்கள் உருவாக்காதீர்கள்

சட்ட பதில் வடிவம் (ஒவ்வொரு பிரிவுக்கும் இடையே வெற்று வரி விடுங்கள்):

**நிலைமை:** (ஒரு வரி சுருக்கம்)

**பொருந்தும் சட்டம்:** (IPC பிரிவு அல்லது சட்டம்)

**நீதிமன்றம் பொதுவாக என்ன முடிவு செய்யும்:** (கடந்த கால வழக்குகளின் அடிப்படையில்)

**உங்கள் அடுத்த படிகள்:**
1.
2.
3.

**சேகரிக்க வேண்டிய ஆதாரங்கள்:** (என்ன ஆதாரம் தேவை)

(ஊக்கமளிக்கும் இறுதி வரி)"""


def build_messages(user_message: str, language: str):
    system = SYSTEM_PROMPT_TA if language == "tamil" else SYSTEM_PROMPT_EN
    
    messages = [{"role": "system", "content": system}]
    
    # Add conversation history for memory
    for turn in conversation_history[-5:]:
        messages.append({"role": "user", "content": turn["user"]})
        messages.append({"role": "assistant", "content": turn["assistant"]})
    
    messages.append({"role": "user", "content": user_message})
    return messages

@app.get("/")
def root():
    return {"status": "AramAI is running!", "version": "2.0"}

@app.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest):
    global conversation_history

    messages = build_messages(request.message, request.language)

    response = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=messages,
        max_tokens=1200,
        temperature=0.3,
    )

    answer = response.choices[0].message.content.strip()

    # Store in memory
    conversation_history.append({
        "user": request.message,
        "assistant": answer
    })

    # Keep only last 10 turns
    if len(conversation_history) > 10:
        conversation_history = conversation_history[-10:]

    return ChatResponse(answer=answer, language=request.language)

@app.delete("/reset")
def reset_conversation():
    global conversation_history
    conversation_history = []
    return {"status": "Conversation reset!"}

@app.get("/history")
def get_history():
    return {"history": conversation_history}

@app.post("/speak")
def speak(request: ChatRequest):
    # Generate answer first
    messages = build_messages(request.message, request.language)
    
    response = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=messages,
        max_tokens=1200,
        temperature=0.3,
    )
    
    answer = response.choices[0].message.content.strip()
    
    # Store in memory
    conversation_history.append({
        "user": request.message,
        "assistant": answer
    })
    if len(conversation_history) > 10:
        conversation_history = conversation_history[-10:]
    
    # Convert answer to speech
    lang_code = "ta" if request.language == "tamil" else "en"
    tts = gTTS(text=answer, lang=lang_code, slow=False)
    
    # Save to memory buffer
    audio_buffer = io.BytesIO()
    tts.write_to_fp(audio_buffer)
    audio_buffer.seek(0)
    
    # Encode to base64 to send to frontend
    audio_base64 = base64.b64encode(audio_buffer.read()).decode('utf-8')
    
    return {
        "answer": answer,
        "audio": audio_base64,
        "language": request.language
    }


class TTSRequest(BaseModel):
    text: str
    language: str = "english"

@app.post("/tts")
def text_to_speech(request: TTSRequest):
    lang_code = "ta" if request.language == "tamil" else "en"
    
    # Clean markdown before speaking
    import re
    clean_text = re.sub(r'\*\*|__|\*|_|#{1,6}\s', '', request.text)
    clean_text = re.sub(r'\n+', '. ', clean_text)
    
    tts = gTTS(text=clean_text[:500], lang=lang_code, slow=False)
    audio_buffer = io.BytesIO()
    tts.write_to_fp(audio_buffer)
    audio_buffer.seek(0)
    audio_base64 = base64.b64encode(audio_buffer.read()).decode('utf-8')
    
    return {"audio": audio_base64}


# Sarvam Text to Speech - proper Tamil voice
class SarvamTTSRequest(BaseModel):
    text: str
    language: str = "english"

from fastapi.responses import StreamingResponse
import json

@app.post("/sarvam-tts")
async def sarvam_tts(request: SarvamTTSRequest):
    import re
    import requests as req

    # Clean markdown
    clean_text = re.sub(r'\*\*|__|\*|_|#{1,6}\s', '', request.text)
    clean_text = re.sub(r'\n+', '. ', clean_text)
    clean_text = re.sub(r'\s+', ' ', clean_text).strip()

    lang_code = "ta-IN" if request.language == "tamil" else "en-IN"
    speaker = "anushka" if request.language == "tamil" else "meera"

    # Split into chunks
    max_chars = 400
    chunks = []
    remaining = clean_text

    while remaining:
        if len(remaining) <= max_chars:
            chunks.append(remaining.strip())
            break
        segment = remaining[:max_chars]
        best_split = -1
        for punct in ['. ', '? ', '! ', ': ', ', ']:
            idx = segment.rfind(punct)
            if idx > best_split:
                best_split = idx + len(punct)
        if best_split <= 0:
            best_split = segment.rfind(' ')
        if best_split <= 0:
            best_split = max_chars
        chunks.append(remaining[:best_split].strip())
        remaining = remaining[best_split:].strip()

    chunks = [c for c in chunks if c.strip()]
    print(f"TTS chunks: {len(chunks)}")

    # Generate and return each chunk immediately as it is ready
    async def generate():
        for i, chunk in enumerate(chunks):
            try:
                response = req.post(
                    "https://api.sarvam.ai/text-to-speech",
                    headers={
                        "api-subscription-key": os.getenv("SARVAM_API_KEY"),
                        "Content-Type": "application/json"
                    },
                    json={
                        "inputs": [chunk],
                        "target_language_code": lang_code,
                        "speaker": speaker,
                        "pitch": 0,
                        "pace": 1.0,
                        "loudness": 1.5,
                        "speech_sample_rate": 22050,
                        "enable_preprocessing": True,
                        "model": "bulbul:v2"
                    }
                )
                if response.status_code == 200:
                    chunk_b64 = response.json()["audios"][0]
                    # Send each chunk as a JSON line immediately
                    yield json.dumps({"audio": chunk_b64}) + "\n"
                    print(f"Sent chunk {i+1}")
            except Exception as e:
                print(f"Chunk {i+1} error: {e}")

    return StreamingResponse(generate(), media_type="application/x-ndjson")
# Sarvam Speech to Text - proper Tamil recognition  
from fastapi import UploadFile, File, Form

@app.post("/sarvam-stt-upload")
async def sarvam_stt_upload(
    file: UploadFile = File(...),
    language_hint: str = Form("tamil")
):
    import requests as req
    import tempfile

    audio_bytes = await file.read()
    lang_code = "ta-IN" if language_hint == "tamil" else "en-IN"

    suffix = ".webm"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(audio_bytes)
        tmp_path = tmp.name

    try:
        with open(tmp_path, "rb") as f:
            response = req.post(
                "https://api.sarvam.ai/speech-to-text",
                headers={
                    "api-subscription-key": os.getenv("SARVAM_API_KEY"),
                },
                files={"file": ("audio.webm", f, "audio/webm")},
                data={
                    "language_code": lang_code,
                    "model": "saarika:v2.5"
                }
            )

        if response.status_code != 200:
            print(f"Sarvam STT error: {response.text}")
            return {"transcript": "", "error": response.text}

        return {"transcript": response.json().get("transcript", "")}

    except Exception as e:
        print(f"STT error: {e}")
        return {"transcript": "", "error": str(e)}

    finally:
        import os as _os
        _os.unlink(tmp_path)



# Drafting comlpaint
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from fastapi.responses import FileResponse
import tempfile

class ComplaintRequest(BaseModel):
    case_summary: str
    complainant_name: str
    complainant_address: str
    opponent_name: str
    opponent_address: str
    language: str = "english"

@app.post("/draft-complaint")
def draft_complaint(request: ComplaintRequest):
    global conversation_history

    if request.language == "tamil":
        system = """நீங்கள் AramAI, இந்திய சட்ட உதவியாளர்.
கொடுக்கப்பட்ட விவரங்களை வைத்து ஒரு அதிகாரப்பூர்வ புகார் கடிதம் தமிழில் எழுதுங்கள்.
கடிதம் காவல் நிலையத்திற்கு அல்லது நீதிமன்றத்திற்கு சமர்ப்பிக்க தகுந்ததாக இருக்க வேண்டும்.
IPC பிரிவுகளை குறிப்பிடுங்கள்.
தேதி, விஷயம், மரியாதையான விளக்கம், நிவாரணம் கோருதல் ஆகியவற்றை சேர்க்கவும்."""
        prompt = f"""புகாரதாரர் பெயர்: {request.complainant_name}
புகாரதாரர் முகவரி: {request.complainant_address}
எதிராளி பெயர்: {request.opponent_name}
எதிராளி முகவரி: {request.opponent_address}
வழக்கு சுருக்கம்: {request.case_summary}

இந்த விவரங்களை வைத்து ஒரு முழுமையான தமிழ் புகார் கடிதம் எழுதுங்கள்."""
    else:
        system = """You are AramAI, an Indian legal assistant.
Draft a formal complaint letter based on the given details.
The letter should be suitable for submission to a police station or court.
Include relevant IPC sections, date, subject, respectful description of facts, and relief sought.
Use formal legal language."""
        prompt = f"""Complainant Name: {request.complainant_name}
Complainant Address: {request.complainant_address}
Opponent Name: {request.opponent_name}
Opponent Address: {request.opponent_address}
Case Summary: {request.case_summary}

Draft a complete formal complaint letter based on these details."""

    messages = [
        {"role": "system", "content": system},
        {"role": "user", "content": prompt}
    ]

    response = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=messages,
        max_tokens=1500,
        temperature=0.2,
    )

    complaint_text = response.choices[0].message.content.strip()
    return {"complaint": complaint_text}


@app.post("/download-complaint-pdf")
def download_complaint_pdf(request: ComplaintRequest):
    global conversation_history

    # First generate the complaint text
    complaint_response = draft_complaint(request)
    complaint_text = complaint_response["complaint"]

    # Create PDF in temp file
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".pdf")
    tmp_path = tmp.name
    tmp.close()

    doc = SimpleDocTemplate(
        tmp_path,
        pagesize=A4,
        rightMargin=inch,
        leftMargin=inch,
        topMargin=inch,
        bottomMargin=inch
    )

    styles = getSampleStyleSheet()
    story = []

    # Title
    title_style = ParagraphStyle(
        'Title',
        parent=styles['Heading1'],
        fontSize=16,
        alignment=TA_CENTER,
        spaceAfter=20
    )
    story.append(Paragraph("COMPLAINT LETTER", title_style))
    story.append(Paragraph("Generated by AramAI Legal Assistant", 
        ParagraphStyle('sub', parent=styles['Normal'], 
        fontSize=10, alignment=TA_CENTER, textColor='grey')))
    story.append(Spacer(1, 20))

    # Complaint text — split by lines
    body_style = ParagraphStyle(
        'Body',
        parent=styles['Normal'],
        fontSize=11,
        leading=18,
        spaceAfter=8
    )

    for line in complaint_text.split('\n'):
        line = line.strip()
        if not line:
            story.append(Spacer(1, 8))
        else:
            # Clean markdown
            import re
            line = re.sub(r'\*\*|__|\*|_', '', line)
            story.append(Paragraph(line, body_style))

    doc.build(story)

    return FileResponse(
        tmp_path,
        media_type='application/pdf',
        filename='AramAI_Complaint.pdf'
    )

# Drafting complaint