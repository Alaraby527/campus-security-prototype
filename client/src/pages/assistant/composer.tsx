import React from 'react';
import { Send, Square } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  streaming: boolean;
  placeholder: string;
}

export const Composer: React.FC<ComposerProps> = ({
  value,
  onChange,
  onSubmit,
  onStop,
  streaming,
  placeholder,
}) => {
  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey) return;
    if (event.nativeEvent.isComposing) return;
    event.preventDefault();
    onSubmit();
  };

  return (
    <div className="flex items-end gap-2">
      <Textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        aria-label="输入问题"
        rows={2}
        disabled={streaming}
        className="min-h-[64px] max-h-[140px] flex-1 resize-none bg-background/40 text-[13px] leading-relaxed"
      />
      {streaming ? (
        <Button
          variant="outline"
          className="h-10 shrink-0 gap-1.5 px-3 text-status-l2 hover:bg-status-l2/10"
          onClick={onStop}
        >
          <Square className="size-3.5" />
          停止生成
        </Button>
      ) : (
        <Button
          className="h-10 shrink-0 gap-1.5 px-3"
          onClick={onSubmit}
          disabled={value.trim().length === 0}
        >
          <Send className="size-3.5" />
          发送
        </Button>
      )}
    </div>
  );
};
