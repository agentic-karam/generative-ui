'use client';

import { useEffect, useRef, useState } from 'react';

type Recognition = {
  continuous: boolean;
  interimResults: boolean;
  onresult:
    | ((event: {
        resultIndex: number;
        results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
      }) => void)
    | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
};

function recognitionClass(): (new () => Recognition) | undefined {
  const scope = globalThis as {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
}

/** Speech-to-text with the browser's own recogniser. `supported` is false where there is none (Firefox). */
export function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(false);
  const recognition = useRef<Recognition | null>(null);
  const sink = useRef(onText);
  sink.current = onText;

  useEffect(() => {
    setSupported(recognitionClass() !== undefined);
    return () => recognition.current?.stop();
  }, []);

  function toggle() {
    if (listening) return recognition.current?.stop();
    const Class = recognitionClass();
    if (!Class) return;
    const instance = new Class();
    instance.continuous = true;
    instance.interimResults = false;
    instance.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result?.isFinal && result[0]) sink.current(result[0].transcript);
      }
    };
    instance.onend = () => setListening(false);
    recognition.current = instance;
    instance.start();
    setListening(true);
  }

  return { supported, listening, toggle };
}
