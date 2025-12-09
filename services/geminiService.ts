
import { GoogleGenAI, Modality, HarmCategory, HarmBlockThreshold } from "@google/genai";
import { decodeBase64, decodeAudioData } from "./audioUtils";
import { VoiceCharacter, Emotion } from "../types";

// Initialize the Gemini client
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const generateEgyptianSpeech = async (
  text: string, 
  voiceName: string,
  emotion: string,
  audioContext: AudioContext
): Promise<{ buffer: AudioBuffer; raw: Int16Array }> => {
  
  let characterBase = "";
  
  // 1. Define Base Character Personality (Strictly 5 Voices)
  if (voiceName === VoiceCharacter.BOY_JOYFUL) {
    characterBase = `
      Base Character: A young Egyptian boy (Age 8).
      Base Voice: High pitch, energetic, fast speaker.
      Dialect: Authentic Cairo Kids Slang.
      Acting: Sound like a real playful boy.
    `;
  } else if (voiceName === VoiceCharacter.GIRL_CHEERFUL) {
    characterBase = `
      Base Character: A young Egyptian girl (Age 8).
      Base Voice: High pitch, soft but energetic.
      Dialect: Authentic Cairo Kids Slang.
      Acting: Sound like a real little girl (cute & sassy).
    `;
  } else if (voiceName === VoiceCharacter.EVIL_MAN) {
    characterBase = `
      Base Character: An Egyptian Villain ('Sharir').
      Base Voice: Deep, raspy, threatening, loud.
      Dialect: Aggressive Cairo Street Slang.
      Acting: Intimidating, scary, distinctively evil laughing.
    `;
  } else if (voiceName === VoiceCharacter.EVIL_WOMAN) {
    characterBase = `
      Base Character: An Egyptian Evil Stepmother.
      Base Voice: Sharp, piercing, sarcastic, high-strung.
      Dialect: Sarcastic Cairo Slang.
      Acting: Wicked, hysterical, mean.
    `;
  } else if (voiceName === VoiceCharacter.STORYTELLER) {
    characterBase = `
      Base Character: An old wise Egyptian grandfather ('Hakawati').
      Base Voice: Deep, slow, warm, breathy.
      Dialect: Traditional warm storytelling style.
      Acting: Calm, engaging, slow paced.
    `;
  }

  // 2. Define Emotional Overlay
  let emotionInstruction = "";
  switch (emotion) {
    case Emotion.HAPPY:
      emotionInstruction = "ACTING: Laughing while speaking. Very high energy. Giggle between words.";
      break;
    case Emotion.SAD:
      emotionInstruction = "ACTING: Crying tone. Voice cracking. Deep breaths. Very slow. Sound heartbroken.";
      break;
    case Emotion.ANGRY:
      emotionInstruction = "ACTING: SCREAMING. Aggressive. Fast. Loud volume. Exploding with rage.";
      break;
    case Emotion.CRYING:
      emotionInstruction = "ACTING: Uncontrollable sobbing. Sniffling (sniff, sniff) between sentences. Heavy breathing.";
      break;
    case Emotion.SCARED:
      emotionInstruction = "ACTING: Terrified. Stuttering. Shaking voice. Whispering in fear. Fast breathing.";
      break;
    case Emotion.WHISPERING:
      emotionInstruction = "ACTING: Whisper close to the mic. Secretive. Very quiet.";
      break;
    default: // NORMAL
      emotionInstruction = "ACTING: Natural, clear, and expressive.";
  }

  const prompt = `
    You are a professional Egyptian voice actor.
    ${characterBase}
    
    CURRENT EMOTION: ${emotion.toUpperCase()}
    ${emotionInstruction}

    SOUND EFFECTS INSTRUCTIONS (Perform these sounds naturally):
    - "(laugh)" -> Perform a real, audible laugh fitting the character.
    - "(scream)" -> Perform a loud scream/yell.
    - "(cry)" -> Perform a sobbing sound.
    - "(gasp)" -> Sharp intake of breath (shock).
    - "(sigh)" -> Audible exhale (relief/tiredness).
    - "(sneeze)" -> Achoo sound.
    - "(cough)" -> Coughing sound.
    - "(snore)" -> Snoring sound.
    - "(yawn)" -> Yawning sound.
    - "(clearthroat)" -> Ahem sound.

    DIALECT RULES:
    - Pronounce Jeem (ج) as Hard 'G' (Egyptian style).
    - Pronounce Qaf (ق) as 'A' (Hamza).
    - IGNORE Arabic Diacritics (Tashkeel) if they ruin the slang flow.
    - Speak naturally like a real person from Cairo.

    Text to act out:
    "${text}"
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text: prompt }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { 
                voiceName: 'Puck' 
            },
          },
        },
        safetySettings: [
          { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
          { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
          { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
          { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
        ],
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    
    if (!base64Audio) {
      const textPart = response.candidates?.[0]?.content?.parts?.[0]?.text;
      if (textPart) {
         console.warn("Model returned text instead of audio:", textPart);
         throw new Error("لم يتمكن الموديل من توليد الصوت. النص قد يكون غير مفهوم.");
      }
      throw new Error("لم يتم استلام بيانات صوتية.");
    }

    const audioBytes = decodeBase64(base64Audio);
    const rawPcm = new Int16Array(audioBytes.buffer);
    const audioBuffer = await decodeAudioData(audioBytes, audioContext, 24000, 1);
    
    return { buffer: audioBuffer, raw: rawPcm };

  } catch (error: any) {
    console.error("Gemini API Error:", error);
    
    const msg = error.message || JSON.stringify(error);
    
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || error.status === 429) {
      throw new Error("⚠️ انتهى الرصيد المجاني مؤقتاً. انتظر دقيقة وحاول تاني.");
    }
    
    throw error;
  }
};
