import { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Columns2, Eye, EyeOff, LayoutGrid, Square } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { haptics } from '@/core/haptics';
import { WIDGET_REGISTRY, type WidgetActionHandlers } from './registry';

interface WidgetGridProps {
  handlers: WidgetActionHandlers;
}

export function WidgetGrid({ handlers }: WidgetGridProps) {
  const { dashboardLayout, updateDashboardLayout } = useAppStore();
  const [editing, setEditing] = useState(false);

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= dashboardLayout.length) return;
    haptics.tap();
    const copy = [...dashboardLayout];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item!);
    void updateDashboardLayout(copy);
  };

  const toggleVisible = (idx: number) => {
    haptics.tap();
    const copy = dashboardLayout.map((item, i) =>
      i === idx ? { ...item, visible: !item.visible } : item
    );
    void updateDashboardLayout(copy);
  };

  const toggleSpan = (idx: number) => {
    haptics.tap();
    const copy = dashboardLayout.map((item, i) =>
      i === idx ? { ...item, span: item.span === 2 ? (1 as const) : (2 as const) } : item
    );
    void updateDashboardLayout(copy);
  };

  const visibleItems = dashboardLayout.filter((w) => w.visible);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-zinc-500">
          {editing ? 'Customize Grid (reorder, resize, toggle)' : 'Dashboard'}
        </span>
        <button
          type="button"
          onClick={() => {
            haptics.tap();
            setEditing((v) => !v);
          }}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition active:scale-95 ${
            editing
              ? 'bg-emerald-500 text-black'
              : 'border border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08]'
          }`}
        >
          {editing ? <Check className="h-3.5 w-3.5" /> : <LayoutGrid className="h-3.5 w-3.5" />}
          <span>{editing ? 'Done' : 'Edit Grid'}</span>
        </button>
      </div>

      {editing ? (
        <div className="space-y-2">
          {dashboardLayout.map((item, idx) => {
            const def = WIDGET_REGISTRY[item.id];
            if (!def) return null;
            return (
              <div
                key={item.id}
                className={`surface-card flex items-center justify-between gap-2 rounded-2xl px-3.5 py-3 ${
                  item.visible ? 'opacity-100' : 'opacity-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-zinc-100">{def.title}</div>
                  <div className="truncate text-[11px] text-zinc-500">{def.description}</div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => toggleSpan(idx)}
                    title={item.span === 2 ? 'Full width (tap for half)' : 'Half width (tap for full)'}
                    className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.05] text-zinc-300 active:scale-95"
                  >
                    {item.span === 2 ? (
                      <Square className="h-3.5 w-3.5" />
                    ) : (
                      <Columns2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => move(idx, -1)}
                    disabled={idx === 0}
                    aria-label="Move up"
                    className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.05] text-zinc-300 disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(idx, 1)}
                    disabled={idx === dashboardLayout.length - 1}
                    aria-label="Move down"
                    className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.05] text-zinc-300 disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleVisible(idx)}
                    aria-label={item.visible ? 'Hide widget' : 'Show widget'}
                    className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                      item.visible
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-white/[0.05] text-zinc-500'
                    }`}
                  >
                    {item.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {visibleItems.map((item) => {
            const def = WIDGET_REGISTRY[item.id];
            if (!def) return null;
            return (
              <div key={item.id} className={item.span === 2 ? 'col-span-2' : 'col-span-1'}>
                {def.render(handlers)}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
