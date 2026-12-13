import React, { useEffect, useState } from 'react';
import { BookmarkPlus, Check, RotateCcw, SlidersHorizontal, Trash2, X } from 'lucide-react';
import {
  BUILT_IN_PRESETS,
  DEFAULT_SYSTEM_INSTRUCTION,
  type GeminiModel,
  type SystemPreset,
  type ThinkingLevelOption,
} from '../types/chat';

interface SystemInstructionsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  systemInstruction: string;
  model: GeminiModel;
  thinkingLevel: ThinkingLevelOption;
  onUpdateConfig: (config: {
    systemInstruction: string;
    model: GeminiModel;
    thinkingLevel: ThinkingLevelOption;
  }) => void;
  savedPresets: SystemPreset[];
  onSavePreset: (preset: { name: string; description: string; instruction: string }) => Promise<void>;
  onDeletePreset: (id: string) => Promise<void>;
}

export function SystemInstructionsPanel({
  isOpen,
  onClose,
  systemInstruction,
  model,
  thinkingLevel,
  onUpdateConfig,
  savedPresets,
  onSavePreset,
  onDeletePreset,
}: SystemInstructionsPanelProps) {
  const [draftInstruction, setDraftInstruction] = useState(systemInstruction);
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [presetDescription, setPresetDescription] = useState('');
  const [savingPreset, setSavingPreset] = useState(false);
  const [justApplied, setJustApplied] = useState(false);

  useEffect(() => {
    setDraftInstruction(systemInstruction);
  }, [systemInstruction]);

  const hasUnsavedChanges = draftInstruction !== systemInstruction;

  const handleApplyInstruction = () => {
    onUpdateConfig({
      systemInstruction: draftInstruction.slice(0, 12000),
      model,
      thinkingLevel,
    });
    setJustApplied(true);
    window.setTimeout(() => setJustApplied(false), 1600);
  };

  const handleSelectPreset = (preset: SystemPreset) => {
    setDraftInstruction(preset.instruction);
    onUpdateConfig({
      systemInstruction: preset.instruction,
      model,
      thinkingLevel,
    });
    setJustApplied(true);
    window.setTimeout(() => setJustApplied(false), 1600);
  };

  const handleResetDefault = () => {
    setDraftInstruction(DEFAULT_SYSTEM_INSTRUCTION);
    onUpdateConfig({
      systemInstruction: DEFAULT_SYSTEM_INSTRUCTION,
      model,
      thinkingLevel,
    });
  };

  const handleSubmitPreset = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = presetName.trim();
    const trimmedInstruction = draftInstruction.trim();
    if (!trimmedName || !trimmedInstruction) return;
    setSavingPreset(true);
    try {
      await onSavePreset({
        name: trimmedName,
        description: presetDescription.trim(),
        instruction: trimmedInstruction,
      });
      setPresetName('');
      setPresetDescription('');
      setShowSaveForm(false);
    } finally {
      setSavingPreset(false);
    }
  };

  const panelBody = (
    <aside className="w-[348px] max-w-[90vw] h-full flex flex-col bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
          <h2 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            System Instructions
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          aria-label="Close system instructions panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {/* Model Selection */}
        <section className="space-y-2">
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Model
          </label>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() =>
                onUpdateConfig({
                  systemInstruction: draftInstruction,
                  model: 'gemini-4-hydrogen',
                  thinkingLevel,
                })
              }
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate ${
                model === 'gemini-4-hydrogen'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              Gemini 4 Hydrogen
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateConfig({
                  systemInstruction: draftInstruction,
                  model: 'gemini-3.5-flash-lite',
                  thinkingLevel,
                })
              }
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate ${
                model === 'gemini-3.5-flash-lite'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              Gemini 3.5 Lite
            </button>
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            {model === 'gemini-4-hydrogen'
              ? 'Balanced intelligence with configurable reasoning depth.'
              : 'Ultra-low latency model for quick drafts and concise Q&A.'}
          </p>
        </section>

        {/* Reasoning Level (Gemini 4 Hydrogen only) */}
        {model === 'gemini-4-hydrogen' && (
          <section className="space-y-2">
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Reasoning Depth
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
              {(['LOW', 'MEDIUM', 'HIGH'] as ThinkingLevelOption[]).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() =>
                    onUpdateConfig({
                      systemInstruction: draftInstruction,
                      model,
                      thinkingLevel: level,
                    })
                  }
                  className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    thinkingLevel === level
                      ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {level === 'LOW' ? 'Low' : level === 'MEDIUM' ? 'Medium' : 'High'}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Custom System Instruction Editor */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="system-instruction-textarea"
              className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Custom System Instruction
            </label>
            <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
              {draftInstruction.length.toLocaleString()} / 12,000
            </span>
          </div>

          <textarea
            id="system-instruction-textarea"
            value={draftInstruction}
            onChange={(e) => setDraftInstruction(e.target.value)}
            maxLength={12000}
            rows={7}
            placeholder="Define persona, tone, formatting rules, domain constraints, or step-by-step instructions..."
            className="w-full p-3 text-[13px] leading-relaxed rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600 resize-y"
          />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleApplyInstruction}
                disabled={!hasUnsavedChanges && !justApplied}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-teal-700 hover:bg-teal-800 text-white transition-colors disabled:opacity-45 whitespace-nowrap"
              >
                {justApplied ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Applied</span>
                  </>
                ) : (
                  <span>Apply to Chat</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowSaveForm((v) => !v)}
                disabled={draftInstruction.trim().length === 0}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-40 whitespace-nowrap"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Save Preset</span>
              </button>
            </div>
            <button
              type="button"
              onClick={handleResetDefault}
              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              title="Reset to default instruction"
              aria-label="Reset to default instruction"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {hasUnsavedChanges && (
            <p className="text-[11px] text-amber-700 dark:text-amber-400">
              Unsaved edits — click Apply to Chat to update this thread.
            </p>
          )}

          {/* Save Preset Form */}
          {showSaveForm && (
            <form
              onSubmit={handleSubmitPreset}
              className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2.5"
            >
              <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                Save as Reusable Preset
              </div>
              <input
                type="text"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="Preset name (e.g., API Architect)"
                maxLength={80}
                required
                className="w-full px-2.5 py-1.5 text-xs rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-teal-600"
              />
              <input
                type="text"
                value={presetDescription}
                onChange={(e) => setPresetDescription(e.target.value)}
                placeholder="Short description (optional)"
                maxLength={240}
                className="w-full px-2.5 py-1.5 text-xs rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-teal-600"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSaveForm(false)}
                  className="px-2.5 py-1 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPreset || !presetName.trim()}
                  className="px-3 py-1 text-xs font-medium rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-50"
                >
                  {savingPreset ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Saved Custom Presets */}
        {savedPresets.length > 0 && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Saved Presets
              </h3>
              <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
                {savedPresets.length}
              </span>
            </div>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
              {savedPresets.map((preset) => {
                const isSelected = systemInstruction.trim() === preset.instruction.trim();
                return (
                  <div
                    key={preset.id}
                    className={`p-3 transition-colors ${
                      isSelected
                        ? 'bg-teal-50/70 dark:bg-teal-950/30'
                        : 'bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleSelectPreset(preset)}
                        className="text-left flex-1 min-w-0"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {preset.name}
                          </span>
                          {isSelected && (
                            <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400 shrink-0">
                              Active
                            </span>
                          )}
                        </div>
                        {preset.description && (
                          <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2">
                            {preset.description}
                          </p>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePreset(preset.id)}
                        className="p-1 rounded text-zinc-400 hover:text-red-600 dark:hover:text-red-400 shrink-0"
                        aria-label={`Delete preset ${preset.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Built-in Starter Templates */}
        <section className="space-y-2.5">
          <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            Starter Templates
          </h3>
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
            {BUILT_IN_PRESETS.map((preset) => {
              const isSelected = systemInstruction.trim() === preset.instruction.trim();
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`w-full text-left p-3 transition-colors ${
                    isSelected
                      ? 'bg-teal-50/70 dark:bg-teal-950/30'
                      : 'bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {preset.name}
                    </span>
                    {isSelected && (
                      <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400 shrink-0">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    {preset.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </aside>
  );

  if (!isOpen) return null;

  return (
    <>
      {/* Desktop docked panel */}
      <div className="hidden xl:block h-full shrink-0">{panelBody}</div>

      {/* Tablet/Mobile slide-over */}
      <div className="fixed inset-0 z-40 xl:hidden flex justify-end">
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
          onClick={onClose}
          aria-hidden="true"
        />
        <div className="relative z-10 h-full">{panelBody}</div>
      </div>
    </>
  );
}
