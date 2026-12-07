import { EventEmitter } from "expo";
import { ExpoSpeechRecognitionModule } from "expo-speech-recognition";
import * as vosk from "react-native-vosk";

type Callback = (text: string) => void;

type SpeechRecognitionEvents = {
  onResult: (res: string) => void;
  onPartialResult: (res: string) => void;
  onFinalResult: (res: string) => void;
  onChangeModel: (model: "expo" | "vosk") => void;
};

const myEmitter = new EventEmitter<SpeechRecognitionEvents>();

export default class SpeechRecognitionService {
  private static instance: SpeechRecognitionService;
  usedModel: "expo" | "vosk" = "vosk";
  voskModelReady = false;
  voskModelRecognizing = false;
  expoModelRecognizing = false;
  micOn = false;
  subscriptions: any[] = [];

  expoPermissGranted = false;

  result = "";
  partialResult = "";

  private voskLoadPromise: Promise<void> | null = null;

  constructor() {
    this.voskModelLoad();
  }

  init() {
    if (!this.voskModelReady) {
      this.voskModelLoad();
    }
    // Expo
    const resultEventExpo = ExpoSpeechRecognitionModule.addListener(
      "result",
      (e) => {
        const finalText = e.results[0]?.transcript;
        if (e.isFinal) {
          this.result = finalText;
          myEmitter.emit("onResult", finalText);
        }
      },
    );

    const endEventExpo = ExpoSpeechRecognitionModule.addListener("end", () => {
      if (this.micOn) {
        console.log("End__");
        this.expoRecord();
      }
    });

    const errorEventExpo = ExpoSpeechRecognitionModule.addListener(
      "error",
      () => {
        if (this.micOn) {
          // console.log("Error__");
          // this.expoRecord();
        }
      },
    );

    // Vosk
    const resultEventVosk = vosk.onResult((res) => {
      const finalText = this.processRes(res);
      console.log("An onResult event has been caught: " + finalText);
      this.result = finalText;
      myEmitter.emit("onResult", finalText);
    });

    const partialResultEventVosk = vosk.onPartialResult((res) => {
      // setResult(res);
      const partialText = this.processRes(res);
      this.partialResult = partialText;
      myEmitter.emit("onPartialResult", partialText);
    });

    const finalResultEventVosk = vosk.onFinalResult((res) => {
      const finalText = this.processRes(res);
      this.result = finalText;
    });

    const errorEventVosk = vosk.onError((e) => {
      console.error("5.." + e);
    });

    const timeoutEventVosk = vosk.onTimeout(() => {
      console.log("Recognizer timed out");
      this.voskModelRecognizing = false;
    });

    this.subscriptions = [
      resultEventVosk,
      partialResultEventVosk,
      finalResultEventVosk,
      errorEventVosk,
      timeoutEventVosk,
      resultEventExpo,
      endEventExpo,
      errorEventExpo,
    ];
  }

  dispose() {
    for (const sub of this.subscriptions) {
      sub?.remove?.();
    }
    this.subscriptions = [];
    this.voskModelUnload();
  }

  private voskModelLoad() {
    // El constructor y el useEffect de init() corren en el mismo montaje, así que
    // dos llamadas concurrentes hacían que StorageService copiara el modelo (~50 MB)
    // dos veces al mismo directorio y una de las dos fallaba con FileNotFoundException.
    // Compartimos la promesa en vuelo para que solo haya una copia.
    if (this.voskLoadPromise) return this.voskLoadPromise;

    this.voskLoadPromise = vosk
      .loadModel("vosk-model-small-es-0.42")
      .then(() => {
        this.voskModelReady = true;
      })
      .catch((e) => {
        console.error(e);
        // Dejar reintentar: si la copia falló, el modelo no quedó cargado.
        this.voskLoadPromise = null;
      });

    return this.voskLoadPromise;
  }

  private voskModelUnload() {
    vosk.unload();
    this.voskLoadPromise = null;
    this.voskModelReady = false;
    this.voskModelRecognizing = false;
  }

  toogleOpenMic(open?: boolean) {
    if (typeof open !== "undefined") {
      this.micOn = open;
    } else {
      this.micOn = !this.micOn;
    }

    if (this.micOn) {
      if (this.usedModel === "expo") {
        this.expoRecord();
      } else {
        this.voskRecord();
      }
    } else {
      this.expoRecordStop();
      this.voskRecordStop();
    }
  }

  processRes(res: string) {
    // react-native-vosk@2.2.0 emite el texto ya parseado (p.ej. "hola").
    // El 2.1.7 con el patch emitía el JSON crudo de la hipótesis ({"text":"hola"}).
    // Aceptamos ambas formas para no depender del payload del patch.
    if (res.trimStart().startsWith("{")) {
      try {
        const parsed: { text?: string } = JSON.parse(res);
        if (typeof parsed.text === "string") return parsed.text;
      } catch {
        // no es JSON: lo tratamos como texto plano
      }
    }
    return res;
  }

  async requestPermiss() {
    const permissRes =
      await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!permissRes.granted) {
      console.log("Permissions not granted", permissRes);
      this.expoPermissGranted = false;
      return false;
    }
    this.expoPermissGranted = true;
    return true;
  }

  async expoRecord() {
    if (!this.expoPermissGranted) {
      if (!(await this.requestPermiss())) return;
    }
    this.expoModelRecognizing = true;
    console.log("Start Expo Recognition...");
    ExpoSpeechRecognitionModule.start({
      lang: "es-CO",
      interimResults: true,
      continuous: false,
    });
  }

  expoRecordStop() {
    if (!this.expoModelRecognizing) return;
    ExpoSpeechRecognitionModule.stop();
    console.log("Stoping Expo recognition...");
    this.expoModelRecognizing = false;
  }

  voskRecord() {
    vosk
      .start()
      .then(() => {
        console.log("Start Vosk recognition...");
        this.voskModelRecognizing = true;
      })
      .catch((e) => console.error(e));
  }

  voskRecordGrammar() {
    vosk
      .start({ grammar: ["hola", "pokemon", "amigos", "[unk]"] })
      .then(() => {
        console.log("Start recognition with grammar...");
        this.voskModelRecognizing = true;
      })
      .catch((e) => console.error(e));
  }

  voskRecordTimeout() {
    vosk
      .start({ timeout: 5000 })
      .then(() => {
        console.log("Start recognition with timeout...");
        this.voskModelRecognizing = true;
      })
      .catch((e) => console.error(e));
  }

  voskRecordStop() {
    if (!this.voskModelRecognizing) return;
    vosk.stop();
    console.log("Stoping Vosk recognition...");
    this.voskModelRecognizing = false;
  }

  changeUsedModel(model: "expo" | "vosk") {
    this.usedModel = model;
  }

  // Emitter

  onResult(callback: (res: string) => void) {
    myEmitter.addListener("onResult", callback);
  }

  onPartialResult(callback: (res: string) => void) {
    myEmitter.addListener("onPartialResult", callback);
  }

  onFinalResult(callback: (res: string) => void) {
    myEmitter.addListener("onFinalResult", callback);
  }

  onChangeModel(callback: (model: "expo" | "vosk") => void) {
    myEmitter.addListener("onChangeModel", callback);
  }

  removeResultListener(callback: (text: string) => void) {
    myEmitter.removeListener("onResult", callback);
  }

  removePartialResultListener(callback: (text: string) => void) {
    myEmitter.removeListener("onPartialResult", callback);
  }

  removeFinalResultListener(callback: (text: string) => void) {
    myEmitter.removeListener("onFinalResult", callback);
  }

  removeChangeModel(callback: (model: "expo" | "vosk") => void) {
    myEmitter.removeListener("onChangeModel", callback);
  }

  static getInstance(): SpeechRecognitionService {
    if (!SpeechRecognitionService.instance) {
      SpeechRecognitionService.instance = new SpeechRecognitionService();
    }
    return SpeechRecognitionService.instance;
  }
}
