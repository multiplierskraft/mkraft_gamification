/**
 * Client voice conversation engine
 * Handles microphone speech recognition (STT), MediaRecorder fallback, and speech synthesis (TTS)
 */

export type VoiceEngineOptions = {
  onTranscriptUpdate?: (text: string, isFinal: boolean) => void;
  onListeningStateChange?: (isListening: boolean) => void;
  onSpeakingStateChange?: (isSpeaking: boolean) => void;
  onAudioLevelChange?: (level: number) => void; // 0 to 100 for live meter
  onError?: (err: string) => void;
};

// Typed speech recognition interface
interface SpeechRecognitionResultItem {
  transcript: string;
}

interface SpeechRecognitionResultList {
  [index: number]: {
    [index: number]: SpeechRecognitionResultItem;
    isFinal: boolean;
    length: number;
  };
  length: number;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

interface IWindowWithSpeech extends Window {
  SpeechRecognition?: new () => SpeechRecognitionInstance;
  webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  webkitAudioContext?: typeof AudioContext;
}

export class VoiceConversationEngine {
  private recognition: SpeechRecognitionInstance | null = null;
  private isListening = false;
  private isSpeaking = false;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private micStream: MediaStream | null = null;
  private animFrameId: number | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private currentAudioSource: AudioBufferSourceNode | null = null;
  private currentTranscript = "";
  private options: VoiceEngineOptions;

  constructor(options: VoiceEngineOptions = {}) {
    this.options = options;
    this.initSpeechRecognition();
  }

  private initSpeechRecognition() {
    if (typeof window === "undefined") return;

    const win = window as unknown as IWindowWithSpeech;
    const SpeechRecognition = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (SpeechRecognition) {
      try {
        const recog = new SpeechRecognition();
        recog.continuous = true;
        recog.interimResults = true;
        recog.lang = "en-US";

        recog.onstart = () => {
          this.isListening = true;
          this.options.onListeningStateChange?.(true);
        };

        recog.onresult = (event: SpeechRecognitionEventLike) => {
          let interimTranscript = "";
          let finalTranscript = "";

          for (let i = event.resultIndex; i < event.results.length; ++i) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              finalTranscript += transcript;
            } else {
              interimTranscript += transcript;
            }
          }

          const currentText = finalTranscript || interimTranscript;
          if (currentText.trim()) {
            this.currentTranscript = currentText.trim();
            this.options.onTranscriptUpdate?.(this.currentTranscript, !!finalTranscript);
          }
        };

        recog.onerror = (event: SpeechRecognitionErrorEventLike) => {
          console.warn("Speech recognition warning/error:", event.error);
          if (event.error === "not-allowed") {
            this.options.onError?.(
              "Microphone permission was denied. Please allow microphone access in your browser.",
            );
          } else if (event.error !== "no-speech") {
            this.options.onError?.(`Speech recognition: ${event.error}`);
          }
        };

        recog.onend = () => {
          // If we still want to be listening, we might let mediaRecorder keep going
          if (!this.mediaRecorder || this.mediaRecorder.state === "inactive") {
            this.isListening = false;
            this.options.onListeningStateChange?.(false);
          }
        };

        this.recognition = recog;
      } catch (e) {
        console.warn("SpeechRecognition init exception:", e);
      }
    }
  }

  public isSpeechSupported(): boolean {
    if (typeof window === "undefined") return false;
    const win = window as unknown as IWindowWithSpeech;
    return !!(
      win.SpeechRecognition ||
      win.webkitSpeechRecognition ||
      (navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
    );
  }

  /**
   * Check if running inside an iframe (like preview sandbox)
   */
  public static isIframe(): boolean {
    try {
      return typeof window !== "undefined" && window.self !== window.top;
    } catch {
      return true;
    }
  }

  /**
   * Request microphone permission and start live listening & recording
   */
  public async startListening(): Promise<{ ok: boolean; reason?: string; inIframe?: boolean }> {
    this.stopSpeaking();
    this.currentTranscript = "";
    this.audioChunks = [];

    const inIframe = VoiceConversationEngine.isIframe();
    let streamAcquired = false;
    let recognitionStarted = false;

    // 1. Explicitly request microphone stream from user
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        this.micStream = stream;
        streamAcquired = true;

        // Set up real-time audio volume analyser for visualizer
        this.setupAudioAnalyser(stream);

        // Set up MediaRecorder as a reliable fallback
        try {
          const recorder = new MediaRecorder(stream);
          this.audioChunks = [];
          recorder.ondataavailable = (e) => {
            if (e.data.size > 0) {
              this.audioChunks.push(e.data);
            }
          };
          recorder.start(250);
          this.mediaRecorder = recorder;
        } catch (recErr) {
          console.warn("MediaRecorder creation note:", recErr);
        }
      } catch (err: unknown) {
        console.warn("Microphone getUserMedia error:", err);
      }
    }

    // 2. Start Web Speech Recognition if available
    if (this.recognition) {
      try {
        this.recognition.abort(); // reset if dirty
        this.recognition.start();
        recognitionStarted = true;
      } catch (e) {
        console.warn("Could not start SpeechRecognition:", e);
      }
    }

    if (streamAcquired || recognitionStarted) {
      this.isListening = true;
      this.options.onListeningStateChange?.(true);
      return { ok: true };
    }

    // Both methods failed
    this.isListening = false;
    this.options.onListeningStateChange?.(false);

    const reason = inIframe
      ? "Microphone access was blocked by the browser preview iframe. Open in a dedicated tab for hardware mic, or click one of the instant Quick Speak responses."
      : "Microphone permission was denied. Please allow microphone permissions in your browser bar, or use Quick Speak.";

    this.options.onError?.(reason);
    return { ok: false, reason, inIframe };
  }

  private setupAudioAnalyser(stream: MediaStream) {
    try {
      const win = window as unknown as IWindowWithSpeech;
      const AudioContextClass = window.AudioContext || win.webkitAudioContext;
      if (!AudioContextClass) return;

      if (!this.audioCtx) {
        this.audioCtx = new AudioContextClass();
      }
      if (this.audioCtx.state === "suspended") {
        this.audioCtx.resume();
      }

      const source = this.audioCtx.createMediaStreamSource(stream);
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      this.analyser = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const updateLevel = () => {
        if (!this.isListening || !this.analyser) {
          this.options.onAudioLevelChange?.(0);
          return;
        }
        this.analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        const normalized = Math.min(100, Math.round((avg / 128) * 100));
        this.options.onAudioLevelChange?.(normalized);
        this.animFrameId = requestAnimationFrame(updateLevel);
      };
      this.animFrameId = requestAnimationFrame(updateLevel);
    } catch (e) {
      console.warn("Audio analyser setup error:", e);
    }
  }

  /**
   * Stop listening and return final transcribed text (from Web Speech or Gemini transcription)
   */
  public async stopListening(): Promise<string> {
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    this.options.onAudioLevelChange?.(0);

    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (e) {
        console.warn("SpeechRecognition stop error:", e);
      }
    }

    let finalRecordedBlob: Blob | null = null;
    if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
      finalRecordedBlob = await new Promise<Blob>((resolve) => {
        if (!this.mediaRecorder) return resolve(new Blob());
        this.mediaRecorder.onstop = () => {
          const blob = new Blob(this.audioChunks, {
            type: this.mediaRecorder?.mimeType || "audio/webm",
          });
          resolve(blob);
        };
        try {
          this.mediaRecorder.stop();
        } catch {
          resolve(new Blob(this.audioChunks));
        }
      });
    }

    // Stop mic stream tracks to release microphone hardware indicator
    if (this.micStream) {
      this.micStream.getTracks().forEach((track) => track.stop());
      this.micStream = null;
    }

    this.isListening = false;
    this.options.onListeningStateChange?.(false);

    // 1. If we got text from Web Speech API, return it
    if (this.currentTranscript.trim()) {
      const text = this.currentTranscript.trim();
      this.currentTranscript = "";
      return text;
    }

    // 2. Fallback: Transcribe audio blob with Gemini 3.8 Flash via /api/voice
    if (finalRecordedBlob && finalRecordedBlob.size > 2000) {
      try {
        const base64Audio = await this.blobToBase64(finalRecordedBlob);
        const res = await fetch("/api/voice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "transcribe",
            audioBase64: base64Audio,
            mimeType: finalRecordedBlob.type || "audio/webm",
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.text) {
            return data.text.trim();
          }
        }
      } catch (e) {
        console.warn("Fallback transcription error:", e);
      }
    }

    return "";
  }

  private blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = reader.result as string;
        // Strip data:audio/xxx;base64, prefix
        const base64 = result.split(",")[1] || result;
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  public async toggleListening(): Promise<boolean> {
    if (this.isListening) {
      await this.stopListening();
      return false;
    } else {
      const res = await this.startListening();
      return res.ok;
    }
  }

  /**
   * Speak character response using Gemini TTS / API or Web Speech Synthesis fallback
   */
  public async speakText(text: string, characterName = "Priya"): Promise<void> {
    this.stopSpeaking();
    this.setSpeaking(true);

    try {
      // 1. Attempt Gemini 3.8 Flash Lite TTS via /api/voice
      const res = await fetch("/api/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          characterName,
          voiceName: characterName.toLowerCase().includes("rehan")
            ? "Puck"
            : characterName.toLowerCase().includes("arjun")
              ? "Fenrir"
              : "Kore",
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.audio) {
          await this.playPcmAudio(data.audio, data.sampleRate || 24000);
          this.setSpeaking(false);
          return;
        }
      }
    } catch (e) {
      console.warn("Server TTS fetch failed, playing fallback synthesis:", e);
    }

    // 2. Client-side SpeechSynthesis fallback
    this.speakWithBrowserSynthesis(text, characterName);
  }

  private playPcmAudio(base64Data: string, sampleRate = 24000): Promise<void> {
    return new Promise((resolve) => {
      try {
        const win = window as unknown as IWindowWithSpeech;
        const AudioContextClass = window.AudioContext || win.webkitAudioContext;
        if (!AudioContextClass) {
          resolve();
          return;
        }
        if (!this.audioCtx || this.audioCtx.state === "closed") {
          this.audioCtx = new AudioContextClass({ sampleRate });
        }

        if (this.audioCtx.state === "suspended") {
          this.audioCtx.resume();
        }

        const binaryString = atob(base64Data);
        // Ensure even number of bytes for 16-bit PCM
        const numSamples = Math.floor(binaryString.length / 2);
        const float32Array = new Float32Array(numSamples);

        for (let i = 0; i < numSamples; i++) {
          const byte1 = binaryString.charCodeAt(i * 2);
          const byte2 = binaryString.charCodeAt(i * 2 + 1);
          let int16 = byte1 | (byte2 << 8);
          if (int16 >= 32768) int16 -= 65536;
          float32Array[i] = int16 / 32768.0;
        }

        const audioBuffer = this.audioCtx.createBuffer(1, float32Array.length, sampleRate);
        audioBuffer.copyToChannel(float32Array, 0);

        const source = this.audioCtx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(this.audioCtx.destination);

        source.onended = () => {
          this.currentAudioSource = null;
          resolve();
        };

        this.currentAudioSource = source;
        source.start(0);
      } catch (err) {
        console.warn("PCM audio playback error:", err);
        resolve(); // gracefully resolve so chain continues
      }
    });
  }

  private speakWithBrowserSynthesis(text: string, characterName: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      this.setSpeaking(false);
      return;
    }

    window.speechSynthesis.cancel();

    const cleanSpeech = text
      .replace(/[*_#`~[\]]/g, "")
      .replace(/\s+/g, " ")
      .trim();

    const utterance = new SpeechSynthesisUtterance(cleanSpeech);

    const isMale =
      characterName.toLowerCase().includes("rehan") ||
      characterName.toLowerCase().includes("arjun");

    utterance.rate = 1.0;
    utterance.pitch = isMale ? 0.95 : 1.05;

    const voices = window.speechSynthesis.getVoices();
    const englishVoices = voices.filter((v) => v.lang.startsWith("en"));
    if (englishVoices.length > 0) {
      if (isMale) {
        const maleVoice = englishVoices.find(
          (v) =>
            v.name.toLowerCase().includes("male") ||
            v.name.toLowerCase().includes("david") ||
            v.name.toLowerCase().includes("george"),
        );
        if (maleVoice) utterance.voice = maleVoice;
      } else {
        const femaleVoice = englishVoices.find(
          (v) =>
            v.name.toLowerCase().includes("female") ||
            v.name.toLowerCase().includes("zira") ||
            v.name.toLowerCase().includes("samantha") ||
            v.name.toLowerCase().includes("victoria") ||
            v.name.toLowerCase().includes("karen"),
        );
        if (femaleVoice) utterance.voice = femaleVoice;
      }
    }

    utterance.onend = () => {
      this.setSpeaking(false);
    };

    utterance.onerror = (e) => {
      console.warn("Speech synthesis error:", e);
      this.setSpeaking(false);
    };

    window.speechSynthesis.speak(utterance);
  }

  public stopSpeaking() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (this.currentAudioSource) {
      try {
        this.currentAudioSource.stop();
      } catch {
        // Source might already have ended
      }
      this.currentAudioSource = null;
    }
    this.setSpeaking(false);
  }

  private setSpeaking(val: boolean) {
    this.isSpeaking = val;
    this.options.onSpeakingStateChange?.(val);
  }

  public cleanup() {
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((track) => track.stop());
      this.micStream = null;
    }
    this.stopSpeaking();
    if (this.audioCtx) {
      try {
        this.audioCtx.close();
      } catch {
        // Ignore
      }
      this.audioCtx = null;
    }
  }
}
