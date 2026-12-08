import { Check, HelpCircle, X } from 'lucide-react';
import type { Judgment } from '../types';

interface JudgmentBadgeProps {
  judgment: Judgment;
  size?: 'sm' | 'md';
  adminTone?: boolean;
}

export function getJudgmentDisplay(judgment: Judgment, adminTone = false) {
  if (judgment === '섭취 가능') {
    return {
      label: '먹어도 돼요',
      styles: 'bg-[#16A34A]/10 text-[#16A34A] dark:text-[#4ade80] border-[#16A34A]/45',
      iconClass: 'text-[#16A34A]',
      Icon: Check,
    };
  }
  if (judgment === '섭취 불가') {
    return {
      label: '먹으면 안 돼요',
      styles: 'bg-[#DC2626]/10 text-[#DC2626] dark:text-[#f87171] border-[#DC2626]/45',
      iconClass: 'text-[#DC2626]',
      Icon: X,
    };
  }
  if (adminTone) {
    return {
      label: '확인 필요',
      styles: 'bg-[#C8C6BE]/30 text-[#4B5563] dark:text-[#D1D5DB] border-[#C8C6BE]',
      iconClass: 'text-[#787670] dark:text-[#C8C6BE]',
      Icon: HelpCircle,
    };
  }
  return {
    label: '확인 필요',
    styles: 'bg-[#9CA3AF]/15 text-[#4B5563] dark:text-[#D1D5DB] border-[#9CA3AF]/60',
    iconClass: 'text-[#9CA3AF]',
    Icon: HelpCircle,
  };
}

export function JudgmentBadge({ judgment, size = 'sm', adminTone = false }: JudgmentBadgeProps) {
  const { label, styles, iconClass, Icon } = getJudgmentDisplay(judgment, adminTone);
  const pad = size === 'md' ? 'px-3 py-1 text-sm gap-1.5' : 'px-2.5 py-1 text-xs gap-1';
  const iconSize = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-md border font-bold whitespace-nowrap shrink-0 ${pad} ${styles}`}
    >
      <Icon className={`${iconSize} ${iconClass} shrink-0`} strokeWidth={2.5} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
