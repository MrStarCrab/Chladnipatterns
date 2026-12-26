import { useState, useEffect, useRef, useCallback } from 'react';

interface SandParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  settled: boolean;
  brightness: number;
}

function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animFrameRef = useRef<number>(0);
  const particlesRef = useRef<SandParticle[]>([]);
  const [frequency, setFrequency] = useState(3);
  const [mode, setMode] = useState(2);
  const [isPlaying, setIsPlaying] = useState(true);
  const [useMic, setUseMic] = useState(false);
  const [sandCount, setSandCount] = useState(8000);
  const [damping, setDamping] = useState(0.95);
  const [colorScheme, setColorScheme] = useState<'classic' | 'golden' | 'ocean'>('classic');
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const detectedFreqRef = useRef<number>(3);

  const getColor = useCallback((brightness: number, scheme: string) => {
    switch (scheme) {
      case 'golden':
        return `rgba(${200 + brightness * 55}, ${160 + brightness * 60}, ${50 + brightness * 50}, ${0.6 + brightness * 0.4})`;
      case 'ocean':
        return `rgba(${100 + brightness * 80}, ${180 + brightness * 75}, ${220 + brightness * 35}, ${0.6 + brightness * 0.4})`;
      default:
        return `rgba(${200 + brightness * 55}, ${190 + brightness * 60}, ${170 + brightness * 80}, ${0.6 + brightness * 0.4})`;
    }
  }, []);

  const initParticles = useCallback((count: number, width: number, height: number) => {
    const particles: SandParticle[] = [];
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 2,
        vy: (Math.random() - 0.5) * 2,
        size: Math.random() * 2 + 0.5,
        settled: false,
        brightness: Math.random() * 0.5 + 0.5,
      });
    }
    return particles;
  }, []);

  const chladniValue = useCallback((x: number, y: number, n: number, m: number, width: number, height: number) => {
    const nx = x / width;
    const ny = y / height;
    return Math.cos(n * Math.PI * nx) * Math.cos(m * Math.PI * ny) -
           Math.cos(m * Math.PI * nx) * Math.cos(n * Math.PI * ny);
  }, []);

  const chladniValueComplex = useCallback((x: number, y: number, n: number, m: number, width: number, height: number) => {
    const nx = x / width;
    const ny = y / height;
    // Более сложная формула для реалистичных фигур Хладни
    const val1 = Math.cos(n * Math.PI * nx) * Math.sin(m * Math.PI * ny);
    const val2 = Math.sin(n * Math.PI * nx) * Math.cos(m * Math.PI * ny);
    const val3 = Math.cos(n * Math.PI * nx) * Math.cos(m * Math.PI * ny);
    return val1 + val2 + val3 * 0.5;
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    if (particlesRef.current.length !== sandCount) {
      particlesRef.current = initParticles(sandCount, width, height);
    }

    const n = Math.floor(frequency);
    const m = mode;

    const animate = () => {
      if (!isPlaying) {
        animFrameRef.current = requestAnimationFrame(animate);
        return;
      }

      // Фон — тёмная пластина
      ctx.fillStyle = '#1a1a2e';
      ctx.fillRect(0, 0, width, height);

      // Рисуем сетку нодовых линий (подсветка)
      ctx.strokeStyle = 'rgba(100, 100, 150, 0.1)';
      ctx.lineWidth = 0.5;
      for (let x = 0; x < width; x += 20) {
        for (let y = 0; y < height; y += 20) {
          const val = chladniValue(x, y, n, m, width, height);
          if (Math.abs(val) < 0.05) {
            ctx.fillStyle = 'rgba(80, 80, 120, 0.15)';
            ctx.fillRect(x - 1, y - 1, 2, 2);
          }
        }
      }

      // Обновляем частицы
      const particles = particlesRef.current;
      const currentFreq = useMic ? detectedFreqRef.current : frequency;
      const currentN = Math.floor(currentFreq);
      const currentM = useMic ? Math.floor(currentFreq * 0.7) + 1 : mode;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        if (!p.settled) {
          // Вычисляем значение поля Хладни в позиции частицы
          const val = chladniValueComplex(p.x, p.y, currentN, currentM, width, height);
          const absVal = Math.abs(val);

          // Градиент поля — частицы движутся к узловым линиям
          const eps = 2;
          const valX = chladniValueComplex(p.x + eps, p.y, currentN, currentM, width, height);
          const valY = chladniValueComplex(p.x, p.y + eps, currentN, currentM, width, height);

          // Сила вибрации — чем дальше от узловой линии, тем сильнее трясёт
          const vibrationStrength = absVal * 3;

          // Движение к минимальным значениям (узловым линиям)
          const gradX = (valX - val) / eps;
          const gradY = (valY - val) / eps;

          // Частица движется против градиента (к нулевым значениям)
          p.vx -= gradX * 0.8;
          p.vy -= gradY * 0.8;

          // Вибрация (случайное дрожание)
          p.vx += (Math.random() - 0.5) * vibrationStrength;
          p.vy += (Math.random() - 0.5) * vibrationStrength;

          // Затухание
          p.vx *= damping;
          p.vy *= damping;

          // Обновляем позицию
          p.x += p.vx;
          p.y += p.vy;

          // Границы
          if (p.x < 0) { p.x = 0; p.vx *= -0.5; }
          if (p.x > width) { p.x = width; p.vx *= -0.5; }
          if (p.y < 0) { p.y = 0; p.vy *= -0.5; }
          if (p.y > height) { p.y = height; p.vy *= -0.5; }

          // Если частица близко к узловой линии — она оседает
          if (absVal < 0.08 && Math.abs(p.vx) < 0.3 && Math.abs(p.vy) < 0.3) {
            p.settled = true;
            p.brightness = 0.7 + Math.random() * 0.3;
          }
        } else {
          // Осевшие частицы тоже немного вибрируют
          const val = chladniValueComplex(p.x, p.y, currentN, currentM, width, height);
          if (Math.abs(val) > 0.15) {
            p.settled = false;
          } else {
            p.x += (Math.random() - 0.5) * 0.2;
            p.y += (Math.random() - 0.5) * 0.2;
          }
        }

        // Рисуем частицу
        const alpha = p.settled ? 1 : 0.7;
        ctx.fillStyle = getColor(p.brightness * alpha, colorScheme);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // Рамка пластины
      ctx.strokeStyle = 'rgba(150, 150, 200, 0.3)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, width - 2, height - 2);

      // Информация о режиме
      ctx.fillStyle = 'rgba(200, 200, 255, 0.7)';
      ctx.font = '12px monospace';
      ctx.fillText(`Mode: (${currentN}, ${currentM})`, 10, height - 10);

      animFrameRef.current = requestAnimationFrame(animate);
    };

    animate();

    return () => {
      cancelAnimationFrame(animFrameRef.current);
    };
  }, [frequency, mode, isPlaying, sandCount, damping, colorScheme, useMic, initParticles, chladniValue, chladniValueComplex, getColor]);

  // Обработка микрофона
  useEffect(() => {
    if (!useMic) {
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach(track => track.stop());
        micStreamRef.current = null;
      }
      return;
    }

    const startMic = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micStreamRef.current = stream;

        const audioContext = new AudioContext();
        audioContextRef.current = audioContext;

        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 2048;
        analyserRef.current = analyser;

        const source = audioContext.createMediaStreamSource(stream);
        source.connect(analyser);

        const detectFrequency = () => {
          if (!analyserRef.current) return;

          const bufferLength = analyserRef.current.frequencyBinCount;
          const dataArray = new Float32Array(bufferLength);
          analyserRef.current.getFloatFrequencyData(dataArray);

          // Находим доминирующую частоту
          let maxVal = -Infinity;
          let maxIndex = 0;
          for (let i = 1; i < bufferLength; i++) {
            if (dataArray[i] > maxVal) {
              maxVal = dataArray[i];
              maxIndex = i;
            }
          }

          const sampleRate = audioContextRef.current?.sampleRate || 44100;
          const freq = (maxIndex * sampleRate) / analyserRef.current.fftSize;

          // Маппинг частоты на режим (50-2000 Hz -> 1-8)
          const mappedFreq = Math.max(1, Math.min(8, Math.floor(freq / 200) + 1));
          detectedFreqRef.current = mappedFreq;

          if (useMic) {
            requestAnimationFrame(detectFrequency);
          }
        };

        detectFrequency();
      } catch (err) {
        console.error('Microphone access denied:', err);
        setUseMic(false);
      }
    };

    startMic();

    return () => {
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach(track => track.stop());
        micStreamRef.current = null;
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, [useMic]);

  const resetSand = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    particlesRef.current = initParticles(sandCount, canvas.width, canvas.height);
  };

  const presets = [
    { name: '(1,2)', n: 1, m: 2 },
    { name: '(2,3)', n: 2, m: 3 },
    { name: '(3,4)', n: 3, m: 4 },
    { name: '(2,5)', n: 2, m: 5 },
    { name: '(4,5)', n: 4, m: 5 },
    { name: '(3,7)', n: 3, m: 7 },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-slate-900 to-indigo-950 flex flex-col items-center p-4">
      <header className="text-center mb-6">
        <h1 className="text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-yellow-100 to-amber-300 mb-2">
          🏜️ Визуализация Хладни
        </h1>
        <p className="text-gray-400 text-sm max-w-xl">
          Симуляция фигур Хладни — песчинки собираются на узловых линиях вибрирующей пластины.
          Изменяйте частоту и режимы для получения различных узоров.
        </p>
      </header>

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Canvas */}
        <div className="relative">
          <canvas
            ref={canvasRef}
            width={600}
            height={600}
            className="rounded-lg shadow-2xl shadow-amber-900/20 border border-gray-700/50"
          />
          <div className="absolute top-3 right-3 bg-black/60 backdrop-blur-sm rounded px-3 py-1 text-xs text-gray-300">
            {useMic ? '🎤 Микрофон' : '🔊 Симуляция'}
          </div>
        </div>

        {/* Controls */}
        <div className="bg-gray-800/60 backdrop-blur-sm rounded-xl p-6 w-80 border border-gray-700/50 space-y-5">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Частота (n): {frequency}
            </label>
            <input
              type="range"
              min="1"
              max="8"
              step="1"
              value={frequency}
              onChange={(e) => setFrequency(Number(e.target.value))}
              className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Режим (m): {mode}
            </label>
            <input
              type="range"
              min="1"
              max="8"
              step="1"
              value={mode}
              onChange={(e) => setMode(Number(e.target.value))}
              className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Количество частиц: {sandCount}
            </label>
            <input
              type="range"
              min="1000"
              max="20000"
              step="1000"
              value={sandCount}
              onChange={(e) => {
                setSandCount(Number(e.target.value));
                resetSand();
              }}
              className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Затухание: {damping.toFixed(2)}
            </label>
            <input
              type="range"
              min="0.8"
              max="0.99"
              step="0.01"
              value={damping}
              onChange={(e) => setDamping(Number(e.target.value))}
              className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Цветовая схема</label>
            <div className="flex gap-2">
              {(['classic', 'golden', 'ocean'] as const).map((scheme) => (
                <button
                  key={scheme}
                  onClick={() => setColorScheme(scheme)}
                  className={`px-3 py-1.5 rounded text-xs font-medium transition-all ${
                    colorScheme === scheme
                      ? 'bg-amber-600 text-white'
                      : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                  }`}
                >
                  {scheme === 'classic' ? '🏜️ Классика' : scheme === 'golden' ? '✨ Золото' : '🌊 Океан'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className={`flex-1 px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                isPlaying
                  ? 'bg-red-600/80 hover:bg-red-600 text-white'
                  : 'bg-green-600/80 hover:bg-green-600 text-white'
              }`}
            >
              {isPlaying ? '⏸ Пауза' : '▶ Старт'}
            </button>
            <button
              onClick={resetSand}
              className="flex-1 px-4 py-2 rounded-lg font-medium text-sm bg-gray-700 hover:bg-gray-600 text-gray-200 transition-all"
            >
              🔄 Сброс
            </button>
          </div>

          <button
            onClick={() => setUseMic(!useMic)}
            className={`w-full px-4 py-2 rounded-lg font-medium text-sm transition-all ${
              useMic
                ? 'bg-purple-600 text-white'
                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
          >
            {useMic ? '🎤 Микрофон активен' : '🎤 Включить микрофон'}
          </button>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Пресеты</label>
            <div className="grid grid-cols-3 gap-2">
              {presets.map((preset) => (
                <button
                  key={preset.name}
                  onClick={() => {
                    setFrequency(preset.n);
                    setMode(preset.m);
                    resetSand();
                  }}
                  className="px-2 py-1.5 rounded text-xs font-mono bg-gray-700/80 text-gray-300 hover:bg-amber-700/50 hover:text-amber-200 transition-all"
                >
                  {preset.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <footer className="mt-8 text-center text-gray-500 text-xs max-w-lg">
        <p>
          Фигуры Хладни — это узоры, которые образуются на вибрирующей пластине, покрытой песком.
          Песчинки скапливаются на узловых линиях — местах, где амплитуда колебаний равна нулю.
          Открытие принадлежит Эрнсту Хладни (1787).
        </p>
        <p className="mt-2 text-gray-600">
          Также доступен Python скрипт: <code className="text-amber-400/70">chladni_simulator.py</code>
        </p>
      </footer>
    </div>
  );
}

export default App;
