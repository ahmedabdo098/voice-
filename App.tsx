
import React, { useState, useRef, useEffect } from 'react';
import { generateEgyptianSpeech } from './services/geminiService';
import { renderProcessedAudio } from './services/audioUtils';
import { GeneratedAudio, VoiceCharacter, Emotion, AudioState } from './types';
import { 
  PlayCircleIcon, StopCircleIcon, 
  TrashIcon, ArrowDownTrayIcon, BoltIcon, 
  MusicalNoteIcon, SignalIcon,
  XMarkIcon, SparklesIcon,
  SpeakerWaveIcon, AdjustmentsHorizontalIcon,
  MicrophoneIcon, ChevronDownIcon, ChevronUpIcon
} from '@heroicons/react/24/solid';

const App: React.FC = () => {
  const [text, setText] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [history, setHistory] = useState<GeneratedAudio[]>([]);
  
  const [selectedVoice, setSelectedVoice] = useState<string>(VoiceCharacter.BOY_JOYFUL);
  const [selectedEmotion, setSelectedEmotion] = useState<string>(Emotion.NORMAL);
  const [audioState, setAudioState] = useState<AudioState>({ isPlaying: false, currentId: null });
  const [error, setError] = useState<string | null>(null);
  
  // Audio FX Settings
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [echoEnabled, setEchoEnabled] = useState<boolean>(false);
  const [radioEnabled, setRadioEnabled] = useState<boolean>(false);
  
  // UI States
  const [showSfx, setShowSfx] = useState<boolean>(false);

  // Audio Refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);

  useEffect(() => {
    audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    return () => { audioContextRef.current?.close(); };
  }, []);

  const handleGenerate = async () => {
    if (!text.trim()) return;
    if (!audioContextRef.current) return;
    if (audioContextRef.current.state === 'suspended') {
      await audioContextRef.current.resume();
    }
    setLoading(true);
    setError(null);
    try {
      const { buffer, raw } = await generateEgyptianSpeech(text, selectedVoice, selectedEmotion, audioContextRef.current);
      const newItem: GeneratedAudio = {
        id: Date.now().toString(),
        text: text,
        audioBuffer: buffer,
        timestamp: Date.now(),
        voiceName: selectedVoice,
        emotion: selectedEmotion,
        rawAudio: raw
      };
      setHistory(prev => [newItem, ...prev]);
      playAudio(newItem);
    } catch (err: any) {
      setError(err.message || "حدث خطأ أثناء تحويل النص.");
    } finally {
      setLoading(false);
    }
  };

  const playAudio = async (item: GeneratedAudio) => {
    if (!audioContextRef.current) return;
    stopAudio();
    const ctx = audioContextRef.current;
    
    const source = ctx.createBufferSource();
    source.buffer = item.audioBuffer;
    source.playbackRate.value = playbackRate;

    let processingNode: AudioNode = source;
    
    // 1. Radio Filter
    if (radioEnabled) {
        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = 1000;
        filter.Q.value = 1.0;
        processingNode.connect(filter);
        processingNode = filter;
    }

    // 2. Echo/Reverb
    if (echoEnabled) {
        const delayNode = ctx.createDelay();
        delayNode.delayTime.value = 0.3;
        const feedbackNode = ctx.createGain();
        feedbackNode.gain.value = 0.4;
        const mainGain = ctx.createGain();
        
        processingNode.connect(mainGain);
        processingNode.connect(delayNode);
        delayNode.connect(feedbackNode);
        feedbackNode.connect(delayNode);
        delayNode.connect(mainGain);
        
        mainGain.connect(ctx.destination);
    } else {
        processingNode.connect(ctx.destination);
    }
    
    source.onended = () => {
        setAudioState({ isPlaying: false, currentId: null });
    };
    source.start();

    activeSourcesRef.current = [source];
    setAudioState({ isPlaying: true, currentId: item.id });
  };

  const stopAudio = () => {
    activeSourcesRef.current.forEach(source => {
        try { source.stop(); } catch(e) {}
    });
    activeSourcesRef.current = [];
    setAudioState({ isPlaying: false, currentId: null });
  };

  const deleteItem = (id: string) => {
    if (audioState.currentId === id) stopAudio();
    setHistory(prev => prev.filter(item => item.id !== id));
  };

  const downloadAudio = async (item: GeneratedAudio) => {
    try {
      const blob = await renderProcessedAudio(item.audioBuffer, { playbackRate, echoEnabled, radioEnabled });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `masri_tts_${item.id}.wav`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) { alert("فشل التحميل"); }
  };

  const insertSfx = (sfxCode: string) => {
    setText(prev => prev + " " + sfxCode + " ");
  };

  // UI Helpers
  const getVoiceEmoji = (v: string) => {
    switch (v) {
      case VoiceCharacter.BOY_JOYFUL: return "👦";
      case VoiceCharacter.GIRL_CHEERFUL: return "👧";
      case VoiceCharacter.EVIL_MAN: return "👺";
      case VoiceCharacter.EVIL_WOMAN: return "😈";
      case VoiceCharacter.STORYTELLER: return "👴";
      default: return "👤";
    }
  };

  const getVoiceName = (v: string) => {
    switch (v) {
      case VoiceCharacter.BOY_JOYFUL: return "ولد";
      case VoiceCharacter.GIRL_CHEERFUL: return "بنت";
      case VoiceCharacter.EVIL_MAN: return "شرير";
      case VoiceCharacter.EVIL_WOMAN: return "شريرة";
      case VoiceCharacter.STORYTELLER: return "حكواتي";
      default: return "";
    }
  };

  const getEmotionLabel = (e: string) => {
    switch (e) {
      case Emotion.NORMAL: return { label: "عادي", emoji: "😐" };
      case Emotion.HAPPY: return { label: "فرحان", emoji: "😂" };
      case Emotion.SAD: return { label: "حزين", emoji: "😔" };
      case Emotion.ANGRY: return { label: "غضبان", emoji: "😡" };
      case Emotion.CRYING: return { label: "بيعيط", emoji: "😭" };
      case Emotion.SCARED: return { label: "مرعوب", emoji: "😨" };
      case Emotion.WHISPERING: return { label: "وشوشة", emoji: "🤫" };
      default: return { label: e, emoji: "😶" };
    }
  };

  const applyMagicScript = () => {
    let script = "";
    switch(selectedVoice) {
      case VoiceCharacter.BOY_JOYFUL:
        script = "يا كابتن! باصي الكورة بقى! أنا واقف لوحدي بقالي ساعة! يلا يا عم!";
        break;
      case VoiceCharacter.GIRL_CHEERFUL:
        script = "يا خبر! الفستان ده تحفة بجد! ماما ممكن تجيبيهولي في العيد؟ بلييييز!";
        break;
      case VoiceCharacter.EVIL_MAN:
        script = "محدش هيقدر يهرب مني النهاردة! (laugh) أنا قفلت كل الأبواب!";
        break;
      case VoiceCharacter.EVIL_WOMAN:
        script = "يا لهوي على الخيبة! هو ده اللي انت فالح فيه؟ غور من وشي الساعة دي!";
        break;
      case VoiceCharacter.STORYTELLER:
        script = "كان فيه زمان، أمير شجاع ركب حصانه الأبيض، وسافر لبلاد بعيدة عشان يدور على الكنز...";
        break;
    }
    setText(script);
  }

  // DARK NEON THEME
  const bgClass = 'bg-[#050505] text-gray-200';
  const panelClass = 'bg-[#0f0f0f] border border-gray-800 shadow-xl';
  const accentGradient = 'bg-gradient-to-r from-red-700 to-purple-900';

  const soundEffects = [
    { label: "ضحك", code: "(laugh)", emoji: "🤣" },
    { label: "صرخة", code: "(scream)", emoji: "😱" },
    { label: "بكاء", code: "(cry)", emoji: "😭" },
    { label: "شهقة", code: "(gasp)", emoji: "😮" },
    { label: "عطس", code: "(sneeze)", emoji: "🤧" },
    { label: "كحة", code: "(cough)", emoji: "😷" },
    { label: "شخير", code: "(snore)", emoji: "😴" },
    { label: "تثاؤب", code: "(yawn)", emoji: "🥱" },
    { label: "تنهيدة", code: "(sigh)", emoji: "😤" },
    { label: "تنحنيح", code: "(clearthroat)", emoji: "🗣️" },
  ];

  return (
    <div className={`min-h-screen ${bgClass} font-sans py-6 px-4 md:px-8 selection:bg-red-900 selection:text-white`}>
      
      {/* Header - 5 VOICES ONLY */}
      <header className="max-w-[1200px] mx-auto flex flex-col items-center gap-8 mb-8">
        <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-red-600">
                <BoltIcon className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-2xl font-black text-white tracking-wider">
                VOICE STUDIO <span className="text-red-600">PRO</span>
            </h1>
        </div>

        {/* 5 Voices Selection */}
        <div className="flex flex-wrap justify-center gap-6">
            {[VoiceCharacter.BOY_JOYFUL, VoiceCharacter.GIRL_CHEERFUL, VoiceCharacter.EVIL_MAN, VoiceCharacter.EVIL_WOMAN, VoiceCharacter.STORYTELLER].map((voice) => (
                <button
                    key={voice}
                    onClick={() => setSelectedVoice(voice)}
                    className={`flex flex-col items-center gap-2 group transition-all duration-300
                        ${selectedVoice === voice ? 'scale-110' : 'opacity-60 hover:opacity-100'}
                    `}
                >
                    <div className={`w-20 h-20 rounded-2xl text-4xl flex items-center justify-center border-2 shadow-2xl transition-all
                        ${selectedVoice === voice 
                            ? 'bg-gradient-to-br from-red-600 to-purple-800 border-white text-white shadow-red-900/50' 
                            : 'bg-gray-900 border-gray-700 text-gray-400 group-hover:border-gray-500'}
                    `}>
                        {getVoiceEmoji(voice)}
                    </div>
                    <span className={`text-xs font-bold uppercase tracking-wider ${selectedVoice === voice ? 'text-white' : 'text-gray-500'}`}>
                        {getVoiceName(voice)}
                    </span>
                </button>
            ))}
        </div>
      </header>

      <main className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* LEFT: CONTROLS DASHBOARD */}
        <div className="lg:col-span-4 space-y-4">
             {/* Emotions Panel */}
             <div className={`${panelClass} rounded-2xl p-6`}>
                <h3 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-4">الحالة المزاجية</h3>
                <div className="grid grid-cols-2 gap-2">
                    {Object.values(Emotion).map(em => {
                        const { label, emoji } = getEmotionLabel(em);
                        return (
                            <button
                                key={em}
                                onClick={() => setSelectedEmotion(em)}
                                className={`px-3 py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all
                                    ${selectedEmotion === em 
                                        ? 'bg-white text-black shadow-[0_0_15px_rgba(255,255,255,0.3)] scale-105' 
                                        : 'bg-black/40 text-gray-400 hover:bg-gray-800'}
                                `}
                            >
                                <span>{emoji}</span>
                                <span>{label}</span>
                            </button>
                        )
                    })}
                </div>
             </div>

             {/* FX Controls */}
             <div className={`${panelClass} rounded-2xl p-6 space-y-6`}>
                <h3 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-2">ميكسر الصوت</h3>
                
                {/* Speed */}
                <div>
                    <div className="flex justify-between text-xs text-gray-400 font-mono mb-2">
                        <span>SPEED</span>
                        <span>{playbackRate.toFixed(1)}x</span>
                    </div>
                    <input 
                        type="range" 
                        min="0.5" max="2.0" step="0.1"
                        value={playbackRate}
                        onChange={(e) => setPlaybackRate(parseFloat(e.target.value))}
                        className="w-full accent-red-600 h-1 bg-gray-800 rounded-lg appearance-none cursor-pointer"
                    />
                </div>

                {/* Toggles */}
                <div className="flex gap-3">
                     <button 
                        onClick={() => setEchoEnabled(!echoEnabled)}
                        className={`flex-1 py-3 rounded-xl flex items-center justify-center gap-2 font-bold text-sm transition-all
                            ${echoEnabled ? 'bg-blue-900/50 text-blue-200 border border-blue-500/50' : 'bg-gray-900 text-gray-500 border border-gray-800'}
                        `}
                    >
                        <SpeakerWaveIcon className="w-4 h-4" />
                        صدى
                    </button>
                    <button 
                        onClick={() => setRadioEnabled(!radioEnabled)}
                        className={`flex-1 py-3 rounded-xl flex items-center justify-center gap-2 font-bold text-sm transition-all
                            ${radioEnabled ? 'bg-green-900/50 text-green-200 border border-green-500/50' : 'bg-gray-900 text-gray-500 border border-gray-800'}
                        `}
                    >
                        <SignalIcon className="w-4 h-4" />
                        راديو
                    </button>
                </div>
             </div>
        </div>

        {/* RIGHT: INPUT & OUTPUT */}
        <div className="lg:col-span-8 space-y-4">
             {/* Input Area */}
            <div className={`${panelClass} rounded-2xl p-1 relative`}>
                {/* SFX Menu (Collapsible) */}
                <div className="bg-[#050505] rounded-t-xl overflow-hidden border-b border-gray-800">
                    <button 
                        onClick={() => setShowSfx(!showSfx)}
                        className="w-full flex items-center justify-between px-4 py-2 text-xs font-bold text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
                    >
                        <span className="flex items-center gap-2">
                            <MicrophoneIcon className="w-4 h-4 text-red-500" />
                            مؤثرات صوتية (10 أصوات)
                        </span>
                        {showSfx ? <ChevronUpIcon className="w-4 h-4" /> : <ChevronDownIcon className="w-4 h-4" />}
                    </button>
                    
                    {showSfx && (
                        <div className="grid grid-cols-5 gap-2 p-4 bg-[#0a0a0a]">
                            {soundEffects.map(sfx => (
                                <button
                                    key={sfx.code}
                                    onClick={() => insertSfx(sfx.code)}
                                    className="flex flex-col items-center justify-center gap-1 p-2 rounded-lg bg-gray-800 hover:bg-red-900/50 hover:text-white text-gray-400 transition-colors"
                                >
                                    <span className="text-lg">{sfx.emoji}</span>
                                    <span className="text-[10px]">{sfx.label}</span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                <div className="p-4">
                    <textarea
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        placeholder="اكتب السيناريو هنا..."
                        className="w-full bg-transparent text-xl text-right text-white placeholder-gray-700 focus:outline-none resize-none h-40 leading-relaxed"
                        dir="rtl"
                    />
                    <div className="flex items-center justify-between pt-4 border-t border-gray-800 mt-2">
                        <button
                            onClick={applyMagicScript}
                            className="flex items-center gap-2 text-yellow-500 hover:text-yellow-300 text-sm font-bold"
                        >
                            <SparklesIcon className="w-4 h-4" />
                            سيناريو جاهز
                        </button>
                        <button
                            onClick={handleGenerate}
                            disabled={loading || !text.trim()}
                            className={`px-8 py-2 rounded-lg font-bold flex items-center gap-2 transition-all
                                ${loading || !text.trim() 
                                    ? 'bg-gray-800 text-gray-500 cursor-not-allowed' 
                                    : 'bg-red-600 text-white hover:bg-red-500 shadow-lg shadow-red-900/50'}
                            `}
                        >
                            {loading ? 'جاري التحضير...' : 'توليد الصوت'}
                            <BoltIcon className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </div>

            {/* Error */}
            {error && (
                <div className="bg-red-900/30 border border-red-500 text-red-200 p-3 rounded-lg text-right text-sm font-bold flex items-center justify-end gap-2">
                    {error}
                    <XMarkIcon className="w-5 h-5" />
                </div>
            )}

            {/* Playlist */}
            <div className="space-y-3">
                {history.map((item) => {
                    const isPlaying = audioState.isPlaying && audioState.currentId === item.id;
                    return (
                        <div key={item.id} className={`${panelClass} rounded-xl p-3 flex items-center gap-4 group hover:border-red-500/30 transition-all`}>
                            <button
                                onClick={() => isPlaying ? stopAudio() : playAudio(item)}
                                className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 transition-colors
                                    ${isPlaying ? 'text-red-500 bg-red-500/10' : 'text-gray-500 bg-gray-800 group-hover:text-white'}
                                `}
                            >
                                {isPlaying ? <StopCircleIcon className="w-10 h-10" /> : <PlayCircleIcon className="w-10 h-10" />}
                            </button>

                            <div className="flex-1 text-right min-w-0" dir="rtl">
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="text-lg">{getVoiceEmoji(item.voiceName)}</span>
                                    <span className="font-bold text-sm text-gray-300">{getVoiceName(item.voiceName)}</span>
                                    <span className="text-[10px] px-2 py-0.5 rounded bg-gray-800 text-gray-500">
                                        {getEmotionLabel(item.emotion).label}
                                    </span>
                                </div>
                                <p className="text-gray-400 text-sm truncate">{item.text}</p>
                            </div>

                            <div className="flex items-center gap-1">
                                <button
                                    onClick={() => downloadAudio(item)}
                                    className="p-2 text-gray-600 hover:text-white hover:bg-white/10 rounded transition-colors"
                                >
                                    <ArrowDownTrayIcon className="w-5 h-5" />
                                </button>
                                <button
                                    onClick={() => deleteItem(item.id)}
                                    className="p-2 text-gray-600 hover:text-red-500 hover:bg-red-900/20 rounded transition-colors"
                                >
                                    <TrashIcon className="w-5 h-5" />
                                </button>
                            </div>
                        </div>
                    )
                })}
            </div>
        </div>

      </main>
    </div>
  );
};

export default App;
