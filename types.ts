
export interface GeneratedAudio {
  id: string;
  text: string;
  audioBuffer: AudioBuffer;
  timestamp: number;
  voiceName: string;
  emotion: string;
  rawAudio: Int16Array; 
}

export enum VoiceCharacter {
  BOY_JOYFUL = 'Puck',    
  GIRL_CHEERFUL = 'Kore', 
  EVIL_MAN = 'Fenrir',    
  EVIL_WOMAN = 'Zephyr',
  STORYTELLER = 'Charon'
}

export enum Emotion {
  NORMAL = 'normal',
  HAPPY = 'happy',
  SAD = 'sad',
  ANGRY = 'angry',
  CRYING = 'crying',
  SCARED = 'scared',
  WHISPERING = 'whispering'
}

export interface AudioState {
  isPlaying: boolean;
  currentId: string | null;
}
