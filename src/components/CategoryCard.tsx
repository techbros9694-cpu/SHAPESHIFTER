/**
 * CategoryCard component for displaying conversion categories
 */

import { CategoryConfig } from '../types';
import { countFilesByCategory } from '../utils/fileUtils';
import { FileInfo } from '../types';

interface CategoryCardProps {
  category: CategoryConfig;
  files: FileInfo[];
  onClick: (category: CategoryConfig['id']) => void;
  isActive?: boolean;
}

const colorClasses: Record<string, string> = {
  primary: 'bg-primary-50 text-primary-600 border-primary-200 hover:border-primary-300',
  green: 'bg-green-50 text-green-600 border-green-200 hover:border-green-300',
  purple: 'bg-purple-50 text-purple-600 border-purple-200 hover:border-purple-300',
  orange: 'bg-orange-50 text-orange-600 border-orange-200 hover:border-orange-300',
  red: 'bg-red-50 text-red-600 border-red-200 hover:border-red-300',
  teal: 'bg-teal-50 text-teal-600 border-teal-200 hover:border-teal-300',
};

export function CategoryCard({ category, files, onClick, isActive = false }: CategoryCardProps) {
  const counts = countFilesByCategory(files);
  const fileCount = counts[category.id];
  const colorClass = colorClasses[category.color] || colorClasses.primary;

  return (
    <button
      type="button"
      onClick={() => onClick(category.id)}
      className={`
        relative group w-full p-6 text-left card
        border-2 transition-all duration-200
        ${isActive ? 'border-primary-500 ring-2 ring-primary-500/20' : colorClass}
      `}
      aria-pressed={isActive}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div
            className={`
              mb-4 flex h-14 w-14 items-center justify-center rounded-xl
              ${isActive ? 'bg-primary-100 text-primary-600' : `bg-${category.color}-100 text-${category.color}-600`}
              transition-colors duration-200 group-hover:scale-105
            `}
            aria-hidden="true"
          >
            {category.icon}
          </div>
          <h3 className="text-lg font-semibold text-neutral-900">{category.label}</h3>
          <p className="mt-1 text-sm text-neutral-600 line-clamp-2">{category.description}</p>
        </div>
        <div
          className={`
            flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-medium
            ${
              isActive
                ? 'bg-primary-600 text-white'
                : `bg-${category.color}-100 text-${category.color}-600`
            }
            transition-colors duration-200
          `}
          aria-label={`${fileCount} files selected for ${category.label}`}
        >
          {fileCount}
        </div>
      </div>

      {fileCount > 0 && (
        <div className="mt-4 flex items-center gap-2 text-xs text-neutral-500">
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
            />
          </svg>
          <span>
            {fileCount} file{fileCount !== 1 ? 's' : ''} ready
          </span>
        </div>
      )}

      {isActive && (
        <div
          className="absolute inset-0 border-2 border-primary-500 rounded-xl pointer-events-none"
          aria-hidden="true"
        />
      )}
    </button>
  );
}

interface CategoryGridProps {
  categories: CategoryConfig[];
  files: FileInfo[];
  onCategorySelect: (category: CategoryConfig['id']) => void;
  activeCategory?: CategoryConfig['id'];
}

export function CategoryGrid({
  categories,
  files,
  onCategorySelect,
  activeCategory,
}: CategoryGridProps) {
  return (
    <section aria-labelledby="categories-heading">
      <h2 id="categories-heading" className="sr-only">
        Conversion Categories
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {categories.map(category => (
          <CategoryCard
            key={category.id}
            category={category}
            files={files}
            onClick={onCategorySelect}
            isActive={activeCategory === category.id}
          />
        ))}
      </div>
    </section>
  );
}
