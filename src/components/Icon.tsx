import { ICON_PATHS } from '../lib/iconPaths.ts';

interface IconProps {
  name: string;
  className?: string;
  size?: number;
  title?: string;
}

const TAG_RE = /<(path|circle|rect|line|ellipse)\s+([^/>]+?)\s*\/?>/g;
const ATTR_RE = /([a-zA-Z0-9-]+)="([^"]*)"/g;

function renderShapes(raw: string) {
  const nodes: React.ReactNode[] = [];
  let match: RegExpExecArray | null;
  let idx = 0;
  TAG_RE.lastIndex = 0;
  while ((match = TAG_RE.exec(raw)) !== null) {
    const [, tag, attrStr] = match;
    const props: Record<string, string> = {};
    let attrMatch: RegExpExecArray | null;
    ATTR_RE.lastIndex = 0;
    while ((attrMatch = ATTR_RE.exec(attrStr)) !== null) {
      props[attrMatch[1]] = attrMatch[2];
    }
    const key = `${tag}-${idx++}`;
    if (tag === 'path') nodes.push(<path key={key} {...props} />);
    else if (tag === 'circle') nodes.push(<circle key={key} {...props} />);
    else if (tag === 'rect') nodes.push(<rect key={key} {...props} />);
    else if (tag === 'line') nodes.push(<line key={key} {...props} />);
    else if (tag === 'ellipse') nodes.push(<ellipse key={key} {...props} />);
  }
  return nodes;
}

export function Icon({ name, className = 'msym', size, title }: IconProps) {
  const raw = ICON_PATHS[name] || ICON_PATHS.fallback;
  return (
    <span
      className={className}
      aria-hidden={title ? undefined : true}
      title={title}
      style={size ? { fontSize: `${size}px` } : undefined}
    >
      <svg
        viewBox="0 0 24 24"
        width="1em"
        height="1em"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {renderShapes(raw)}
      </svg>
    </span>
  );
}
