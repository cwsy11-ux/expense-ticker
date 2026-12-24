import {
  Clapperboard,
  Coffee,
  Plane,
  ShoppingBag,
  TrainFront,
  Utensils,
} from 'lucide-react';
import type { CategoryId } from '../types/finance';

interface CategoryIconProps {
  category: CategoryId;
  className?: string;
}

export function CategoryIcon({ category, className = 'w-4 h-4' }: CategoryIconProps) {
  switch (category) {
    case 'dining':
      return <Utensils className={className} />;
    case 'transport':
      return <TrainFront className={className} />;
    case 'shopping':
      return <ShoppingBag className={className} />;
    case 'entertainment':
      return <Clapperboard className={className} />;
    case 'coffee':
      return <Coffee className={className} />;
    case 'travel':
      return <Plane className={className} />;
  }
}
