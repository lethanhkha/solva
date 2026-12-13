import {
  BookOpen,
  Briefcase,
  Code2,
  Folder,
  Home,
  Layers,
  Sparkles,
  Target,
} from 'lucide-react';

export function ProjectIconView({
  icon,
  color,
  className = 'h-4 w-4',
}: {
  icon: string;
  color?: string;
  className?: string;
}) {
  const style = color ? { color } : undefined;
  switch (icon) {
    case 'briefcase':
      return <Briefcase className={className} style={style} />;
    case 'code-2':
      return <Code2 className={className} style={style} />;
    case 'book-open':
      return <BookOpen className={className} style={style} />;
    case 'home':
      return <Home className={className} style={style} />;
    case 'layers':
      return <Layers className={className} style={style} />;
    case 'target':
      return <Target className={className} style={style} />;
    case 'sparkles':
      return <Sparkles className={className} style={style} />;
    default:
      return <Folder className={className} style={style} />;
  }
}
