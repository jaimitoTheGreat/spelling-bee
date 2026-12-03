export function reproducirPalabra(texto: string, audioUrl?: string | null): Promise<void> {
  if (!audioUrl) return usarTTS(texto);

  return new Promise((resolve) => {
    const audio = new Audio(audioUrl);
    let usandoTTS = false;
    const reproducirTTS = () => {
      if (usandoTTS) return;
      usandoTTS = true;
      void usarTTS(texto).then(resolve);
    };

    audio.onended = () => {
      if (!usandoTTS) resolve();
    };
    audio.onerror = reproducirTTS;
    audio.play().catch(reproducirTTS);
  });
}

function usarTTS(texto: string): Promise<void> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    console.warn("Este navegador no soporta síntesis de voz.");
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(texto);
    utter.lang = "en-US";
    utter.rate = 0.85;
    utter.onend = () => resolve();
    utter.onerror = () => resolve();
    window.speechSynthesis.speak(utter);
  });
}