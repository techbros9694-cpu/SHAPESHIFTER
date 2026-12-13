/**
 * Tests for CategoryCard component
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CategoryCard, CategoryGrid } from './CategoryCard';
import { CATEGORIES } from '../utils/fileUtils';
import { FileInfo } from '../types';

const mockFile: FileInfo = {
  id: '1',
  name: 'test.mp4',
  size: 1024 * 1024,
  type: 'video/mp4',
  lastModified: Date.now(),
  category: 'video',
  file: new File([''], 'test.mp4'),
};

const mockFiles: FileInfo[] = [
  mockFile,
  { ...mockFile, id: '2', name: 'test2.mp4', category: 'video' },
  { ...mockFile, id: '3', name: 'test3.jpg', category: 'image' },
];

describe('CategoryCard', () => {
  const mockOnClick = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders category label and description', () => {
    render(<CategoryCard category={CATEGORIES[0]} files={[]} onClick={mockOnClick} />);

    expect(screen.getByText('Video')).toBeInTheDocument();
    expect(screen.getByText('Convert video formats')).toBeInTheDocument();
  });

  it('shows file count badge when files exist', () => {
    render(<CategoryCard category={CATEGORIES[0]} files={mockFiles} onClick={mockOnClick} />);

    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('2 files ready')).toBeInTheDocument();
  });

  it('does not show file count when no files', () => {
    render(<CategoryCard category={CATEGORIES[0]} files={[]} onClick={mockOnClick} />);

    expect(screen.queryByText('files ready')).not.toBeInTheDocument();
  });

  it('calls onClick when clicked', () => {
    render(<CategoryCard category={CATEGORIES[0]} files={[]} onClick={mockOnClick} />);

    const button = screen.getByRole('button', { name: /video/i });
    fireEvent.click(button);

    expect(mockOnClick).toHaveBeenCalledWith('video');
  });

  it('applies active styles when isActive is true', () => {
    render(
      <CategoryCard category={CATEGORIES[0]} files={[]} onClick={mockOnClick} isActive={true} />
    );

    const card = screen.getByRole('button', { name: /video/i });
    expect(card).toHaveClass('border-primary-500');
    expect(card).toHaveClass('ring-2');
    expect(card).toHaveClass('ring-primary-500/20');
  });

  it('applies category color classes', () => {
    render(<CategoryCard category={CATEGORIES[0]} files={[]} onClick={mockOnClick} />);

    const card = screen.getByRole('button', { name: /video/i });
    expect(card).toHaveClass('bg-primary-50');
    expect(card).toHaveClass('text-primary-600');
    expect(card).toHaveClass('border-primary-200');
  });

  it('shows icon', () => {
    render(<CategoryCard category={CATEGORIES[0]} files={[]} onClick={mockOnClick} />);

    const icon = screen.getByRole('img', { hidden: true });
    expect(icon).toBeInTheDocument();
  });

  it('has correct aria-pressed attribute', () => {
    render(
      <CategoryCard category={CATEGORIES[0]} files={[]} onClick={mockOnClick} isActive={true} />
    );

    const button = screen.getByRole('button', { name: /video/i });
    expect(button).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('CategoryGrid', () => {
  const mockOnCategorySelect = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders all six categories', () => {
    render(
      <CategoryGrid categories={CATEGORIES} files={[]} onCategorySelect={mockOnCategorySelect} />
    );

    expect(screen.getByText('Video')).toBeInTheDocument();
    expect(screen.getByText('Audio')).toBeInTheDocument();
    expect(screen.getByText('Images')).toBeInTheDocument();
    expect(screen.getByText('Documents')).toBeInTheDocument();
    expect(screen.getByText('Archives')).toBeInTheDocument();
    expect(screen.getByText('Utilities')).toBeInTheDocument();
  });

  it('passes files to each CategoryCard', () => {
    render(
      <CategoryGrid
        categories={CATEGORIES}
        files={mockFiles}
        onCategorySelect={mockOnCategorySelect}
      />
    );

    // Video should show 2 files
    expect(screen.getByText('2 files ready')).toBeInTheDocument();
    // Image should show 1 file
    expect(screen.getByText('1 file ready')).toBeInTheDocument();
  });

  it('calls onCategorySelect when category clicked', () => {
    render(
      <CategoryGrid categories={CATEGORIES} files={[]} onCategorySelect={mockOnCategorySelect} />
    );

    const videoCard = screen.getByRole('button', { name: /video/i });
    fireEvent.click(videoCard);

    expect(mockOnCategorySelect).toHaveBeenCalledWith('video');
  });

  it('highlights active category', () => {
    render(
      <CategoryGrid
        categories={CATEGORIES}
        files={[]}
        onCategorySelect={mockOnCategorySelect}
        activeCategory="video"
      />
    );

    const videoCard = screen.getByRole('button', { name: /video/i });
    expect(videoCard).toHaveClass('border-primary-500');
    expect(videoCard).toHaveClass('ring-2');

    const audioCard = screen.getByRole('button', { name: /audio/i });
    expect(audioCard).not.toHaveClass('border-primary-500');
  });
});
