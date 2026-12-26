import React, { useRef, useState } from 'react';
import {
  Calculator,
  Camera,
  Code2,
  Copy,
  Check,
  Download,
  ExternalLink,
  FileText,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Languages,
  PenTool,
  Upload,
  Volume2,
} from 'lucide-react';
import { AssistantLanguage, GroundingSource, StudioToolId } from '../types';
import { evaluateMathExpression, LANGUAGE_OPTIONS } from '../lib/storage';
import { SafeMarkdown } from './SafeMarkdown';
import { apiUrl } from '../lib/api';

interface StudioViewProps {
  defaultLanguage: AssistantLanguage;
  onSpeakText: (text: string, lang: AssistantLanguage) => void;
}

const TOOLS: Array<{ id: StudioToolId; label: string; icon: React.ComponentType<{ className?: string }>; desc: string }> = [
  { id: 'photo', label: 'Photo AI', icon: Camera, desc: 'Analyze photos, objects & text' },
  { id: 'image', label: 'Image Gen', icon: ImageIcon, desc: 'Create images from prompts' },
  { id: 'writer', label: 'Writer', icon: PenTool, desc: 'Emails, essays & social posts' },
  { id: 'translator', label: 'Translate', icon: Languages, desc: 'English, Urdu, Hindi & Sindhi' },
  { id: 'coder', label: 'Coder', icon: Code2, desc: 'Write, debug & explain code' },
  { id: 'homework', label: 'Homework', icon: GraduationCap, desc: 'Step-by-step tutoring' },
  { id: 'search', label: 'Web Search', icon: Globe, desc: 'Live cited search answers' },
  { id: 'summarizer', label: 'Summarizer', icon: FileText, desc: 'Condense notes, articles & PDFs' },
  { id: 'calculator', label: 'Calculator', icon: Calculator, desc: 'Instant math + AI solver' },
];

const CALC_KEYS = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', '(', ')', '^', '+', 'C', '='];

export const StudioView: React.FC<StudioViewProps> = ({ defaultLanguage, onSpeakText }) => {
  const [activeTool, setActiveTool] = useState<StudioToolId>('translator');
  const [prompt, setPrompt] = useState('');
  const [targetLang, setTargetLang] = useState<AssistantLanguage>(defaultLanguage === 'auto' ? 'ur' : defaultLanguage);
  const [tone, setTone] = useState('Professional');
  const [codeLang, setCodeLang] = useState('TypeScript');
  const [subject, setSubject] = useState('Mathematics');
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [fileData, setFileData] = useState<{ name: string; mimeType: string; dataBase64: string; previewUrl?: string; kind: 'image' | 'document' } | null>(null);
  const [loading, setLoading] = useState(false);
  const [resultText, setResultText] = useState('');
  const [resultImage, setResultImage] = useState('');
  const [sources, setSources] = useState<GroundingSource[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const [calcExpr, setCalcExpr] = useState('');
  const [calcInstant, setCalcInstant] = useState<string>('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const selectTool = (id: StudioToolId) => {
    setActiveTool(id);
    setErrorMsg('');
    setResultText('');
    setResultImage('');
    setSources([]);
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setErrorMsg('Please select a file under 8 MB.');
      return;
    }
    const isImg = file.type.startsWith('image/');
    const reader = new FileReader();
    reader.onload = () => {
      const str = String(reader.result || '');
      const comma = str.indexOf(',');
      setFileData({
        name: file.name,
        mimeType: file.type || (isImg ? 'image/jpeg' : 'application/pdf'),
        dataBase64: comma !== -1 ? str.slice(comma + 1) : '',
        previewUrl: isImg ? str : undefined,
        kind: isImg ? 'image' : 'document',
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const runTool = async () => {
    setErrorMsg('');
    setResultText('');
    setResultImage('');
    setSources([]);
    setLoading(true);

    try {
      if (activeTool === 'image') {
        const res = await fetch(apiUrl('/api/image/generate'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, aspectRatio }),
        });
        const data = (await res.json()) as { imageUrl?: string; error?: string };
        if (!res.ok) {
          setErrorMsg(data.error || 'Image generation failed.');
        } else {
          setResultImage(data.imageUrl || '');
        }
      } else {
        const res = await fetch(apiUrl('/api/studio'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tool: activeTool,
            prompt: activeTool === 'calculator' ? prompt || calcExpr : prompt,
            targetLanguage: targetLang,
            tone,
            codeLanguage: codeLang,
            subject,
            attachment: fileData
              ? { mimeType: fileData.mimeType, dataBase64: fileData.dataBase64, kind: fileData.kind }
              : null,
          }),
        });
        const data = (await res.json()) as { text?: string; sources?: GroundingSource[]; error?: string };
        if (!res.ok) {
          setErrorMsg(data.error || 'Request failed. Please try again.');
        } else {
          setResultText(data.text || '');
          setSources(data.sources || []);
        }
      }
    } catch {
      setErrorMsg('Network error reaching ZARA AI backend.');
    } finally {
      setLoading(false);
    }
  };

  const handleCalcKey = (key: string) => {
    if (key === 'C') {
      setCalcExpr('');
      setCalcInstant('');
      return;
    }
    if (key === '=') {
      const evaluated = evaluateMathExpression(calcExpr);
      setCalcInstant(evaluated.ok ? String(evaluated.result) : evaluated.error);
      return;
    }
    const next = calcExpr + key;
    setCalcExpr(next);
    const live = evaluateMathExpression(next);
    if (live.ok) setCalcInstant(String(live.result));
  };

  const handleCopy = () => {
    navigator.clipboard?.writeText(resultText).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const currentMeta = TOOLS.find((t) => t.id === activeTool)!;

  return (
    <div className="h-full overflow-y-auto px-4 pt-4 pb-8 sm:px-6 lg:px-10">
      <div className="mx-auto max-w-5xl space-y-5">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white sm:text-3xl">
            AI Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Dedicated tools powered securely by ZARA&apos;s backend Gemini engine.
          </p>
        </div>

        {/* Horizontal Tool Selector */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {TOOLS.map((tool) => {
            const Icon = tool.icon;
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => selectTool(tool.id)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3.5 text-xs font-medium transition whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                  active
                    ? 'bg-gradient-to-r from-violet-600 to-blue-500 text-white shadow-[0_0_20px_rgba(124,58,237,0.4)]'
                    : 'zara-glass text-slate-700 hover:text-sky-500 dark:text-slate-200 dark:hover:text-sky-300'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tool.label}</span>
              </button>
            );
          })}
        </div>

        {/* Workspace Card */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Input Column */}
          <div className="space-y-4 zara-glass rounded-3xl p-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {currentMeta.label}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{currentMeta.desc}</p>
            </div>

            {activeTool === 'calculator' ? (
              <div className="space-y-3">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-right dark:border-violet-500/20 dark:bg-[#07080F]">
                  <input
                    type="text"
                    value={calcExpr}
                    onChange={(e) => {
                      setCalcExpr(e.target.value);
                      const ev = evaluateMathExpression(e.target.value);
                      setCalcInstant(ev.ok ? String(ev.result) : '');
                    }}
                    placeholder="e.g. (125 * 8) / 5"
                    className="w-full bg-transparent text-right font-mono text-xl text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white"
                  />
                  <div className="mt-1 min-h-[24px] font-mono text-sm font-medium text-violet-600 tabular-nums dark:text-violet-400">
                    {calcInstant ? `= ${calcInstant}` : ''}
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {CALC_KEYS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleCalcKey(key)}
                      className={`min-h-[46px] rounded-xl font-mono text-base font-medium transition active:scale-95 ${
                        key === '='
                          ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                          : key === 'C'
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                            : 'border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-white/10 dark:bg-[#14192C] dark:text-slate-100 dark:hover:bg-[#1C233D]'
                      }`}
                    >
                      {key}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={2}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Or enter a word problem for step-by-step AI solving…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none dark:border-violet-500/20 dark:bg-[#07080F] dark:text-white"
                />
              </div>
            ) : (
              <>
                {/* Contextual options */}
                {(activeTool === 'translator' ||
                  activeTool === 'writer' ||
                  activeTool === 'homework' ||
                  activeTool === 'summarizer' ||
                  activeTool === 'photo') && (
                  <div className="flex flex-wrap gap-2">
                    {LANGUAGE_OPTIONS.filter((l) => l.id !== 'auto').map((lang) => (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => setTargetLang(lang.id)}
                        className={`min-h-[36px] rounded-lg px-3 text-xs font-medium transition ${
                          targetLang === lang.id
                            ? 'bg-violet-600 text-white'
                            : 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-white/10 dark:bg-[#14192C] dark:text-slate-300'
                        }`}
                      >
                        {lang.native}
                      </button>
                    ))}
                  </div>
                )}

                {activeTool === 'writer' && (
                  <select
                    value={tone}
                    onChange={(e) => setTone(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:outline-none dark:border-violet-500/20 dark:bg-[#14192C] dark:text-white"
                  >
                    {['Professional', 'Friendly', 'Formal', 'Persuasive', 'Concise', 'Creative'].map((t) => (
                      <option key={t} value={t}>{t} tone</option>
                    ))}
                  </select>
                )}

                {activeTool === 'coder' && (
                  <select
                    value={codeLang}
                    onChange={(e) => setCodeLang(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:outline-none dark:border-violet-500/20 dark:bg-[#14192C] dark:text-white"
                  >
                    {['TypeScript', 'JavaScript', 'Python', 'Kotlin (Android)', 'Java', 'HTML/CSS', 'SQL'].map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                )}

                {activeTool === 'homework' && (
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:outline-none dark:border-violet-500/20 dark:bg-[#14192C] dark:text-white"
                  >
                    {['Mathematics', 'Physics', 'Chemistry', 'Biology', 'Computer Science', 'English', 'Urdu', 'History'].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                )}

                {activeTool === 'image' && (
                  <div className="flex flex-wrap gap-2">
                    {['1:1', '3:4', '4:3', '9:16', '16:9'].map((ratio) => (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() => setAspectRatio(ratio)}
                        className={`min-h-[36px] rounded-lg px-3 font-mono text-xs transition ${
                          aspectRatio === ratio
                            ? 'bg-blue-600 text-white'
                            : 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-white/10 dark:bg-[#14192C] dark:text-slate-300'
                        }`}
                      >
                        {ratio}
                      </button>
                    ))}
                  </div>
                )}

                {(activeTool === 'photo' || activeTool === 'summarizer' || activeTool === 'homework') && (
                  <div>
                    <input
                      ref={fileRef}
                      type="file"
                      accept={activeTool === 'photo' ? 'image/*' : 'image/*,application/pdf,text/plain,.md'}
                      onChange={handleFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 text-xs font-medium text-slate-700 transition hover:border-violet-500 dark:border-violet-500/35 dark:bg-[#14192C] dark:text-slate-200"
                    >
                      <Upload className="h-4 w-4" />
                      <span>{fileData ? fileData.name : activeTool === 'photo' ? 'Upload or take a photo' : 'Upload document or photo'}</span>
                    </button>
                    {fileData?.previewUrl && (
                      <img
                        src={fileData.previewUrl}
                        alt="Upload preview"
                        className="mt-2.5 max-h-40 w-full rounded-xl object-cover"
                      />
                    )}
                  </div>
                )}

                <textarea
                  rows={5}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={
                    activeTool === 'image'
                      ? 'Describe the image to generate…'
                      : activeTool === 'translator'
                        ? 'Enter text in any language to translate…'
                        : activeTool === 'summarizer'
                          ? 'Paste article text or upload a document above…'
                          : activeTool === 'coder'
                            ? 'Describe what to build or paste code to debug…'
                            : activeTool === 'search'
                              ? 'Search the live web with ZARA AI…'
                              : 'Enter your prompt…'
                  }
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none dark:border-violet-500/20 dark:bg-[#07080F] dark:text-white"
                />
              </>
            )}

            <button
              type="button"
              onClick={runTool}
              disabled={loading || (!prompt.trim() && !fileData && !(activeTool === 'calculator' && calcExpr.trim()))}
              className="min-h-[48px] w-full rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-5 text-sm font-medium text-white transition hover:from-violet-500 hover:to-blue-500 active:scale-[0.99] disabled:opacity-50"
            >
              {loading
                ? 'Processing…'
                : activeTool === 'image'
                  ? 'Generate Image'
                  : activeTool === 'calculator'
                    ? 'Solve Step-by-Step with AI'
                    : `Run ${currentMeta.label}`}
            </button>
          </div>

          {/* Output Column */}
          <div className="flex min-h-[280px] flex-col zara-glass rounded-3xl p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="font-display text-sm font-semibold text-slate-900 dark:text-white">Output</span>
              {resultText && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSpeakText(resultText, targetLang)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Speak</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              )}
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                {errorMsg}
              </div>
            )}

            {resultImage ? (
              <div className="space-y-3">
                <img
                  src={resultImage}
                  alt="AI generated visual"
                  referrerPolicy="no-referrer"
                  className="w-full rounded-2xl object-cover"
                />
                <a
                  href={resultImage}
                  download={`zara-ai-${Date.now()}.png`}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:border-violet-500/25 dark:bg-[#14192C] dark:text-white"
                >
                  <Download className="h-4 w-4" />
                  Download PNG
                </a>
              </div>
            ) : resultText ? (
              <div className="flex-1 overflow-y-auto">
                <SafeMarkdown content={resultText} />
                {sources.length > 0 && (
                  <div className="mt-4 border-t border-slate-200 pt-3 dark:border-white/10">
                    <div className="mb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">Web Sources</div>
                    <div className="space-y-1.5">
                      {sources.map((s) => (
                        <a
                          key={s.url}
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 text-xs text-blue-600 hover:underline dark:text-blue-400"
                        >
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{s.title || s.url}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : !errorMsg ? (
              <div className="flex flex-1 flex-col items-center justify-center text-center text-sm text-slate-400 dark:text-slate-500">
                <p>Results from {currentMeta.label} will appear here.</p>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};
