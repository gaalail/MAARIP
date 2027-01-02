import React from 'react';
import type { AgentClass } from '../types';
import { getClassMeta } from '../utils/format';

interface ClassIconProps {
  agentClass: AgentClass;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  className?: string;
}

const SIZE_MAP: Record<NonNullable<ClassIconProps['size']>, string> = {
  xs: 'w-4 h-4',
  sm: 'w-5 h-5',
  md: 'w-6 h-6',
  lg: 'w-8 h-8',
};

export const classIconUrl = (agentClass: AgentClass): string =>
  `/sprites/classes/${agentClass}.png`;

export const ClassIcon: React.FC<ClassIconProps> = ({
  agentClass,
  size = 'sm',
  showLabel = false,
  className = '',
}) => {
  const meta = getClassMeta(agentClass);
  const title = `${agentClass} — ${meta.role}`;
  if (!showLabel) {
    return (
      <img
        src={classIconUrl(agentClass)}
        alt={agentClass}
        title={title}
        className={`${SIZE_MAP[size]} object-contain shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)] ${className}`}
      />
    );
  }
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 font-semibold ${meta.color} ${className}`}
    >
      <img
        src={classIconUrl(agentClass)}
        alt={agentClass}
        className={`${SIZE_MAP[size]} object-contain shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]`}
      />
      <span>{agentClass}</span>
    </span>
  );
};
