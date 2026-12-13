/**
 * Tests for DropZone component
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DropZone } from './DropZone';

describe('DropZone', () => {
  const mockOnFilesSelected = vi.fn();

  const defaultProps = {
    onFilesSelected: mockOnFilesSelected,
    acceptedTypes: ['.txt', '.jpg', '.mp4'],
    maxFiles: 10,
    maxFileSize: 100 * 1024 * 1024,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders drop zone with correct text', () => {
    render(<DropZone {...defaultProps} />);

    expect(screen.getByText('Drag & drop files here')).toBeInTheDocument();
    expect(screen.getByText('or click to browse')).toBeInTheDocument();
  });

  it('shows drag active state', () => {
    render(<DropZone {...defaultProps} />);

    const dropZone = screen.getByRole('button', { name: /drag and drop files here/i });
    fireEvent.dragEnter(dropZone);

    expect(screen.getByText('Drop files here')).toBeInTheDocument();
  });

  it('handles file drop', () => {
    render(<DropZone {...defaultProps} />);

    const file = new File(['test'], 'test.txt', { type: 'text/plain' });
    const dropZone = screen.getByRole('button', { name: /drag and drop files here/i });

    fireEvent.drop(dropZone, {
      dataTransfer: { files: [file] },
    });

    expect(mockOnFilesSelected).toHaveBeenCalled();
  });

  it('handles file selection via click', async () => {
    const { container } = render(<DropZone {...defaultProps} />);

    const file = new File(['test'], 'test.txt', { type: 'text/plain' });

    // Get the hidden file input directly using querySelector on container
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    // Use userEvent to upload file directly to the hidden input
    const user = userEvent.setup();
    await user.upload(input, file);

    // Wait for the state to update
    await waitFor(() => {
      expect(mockOnFilesSelected).toHaveBeenCalled();
    });
  });

  it('displays selected files', async () => {
    const { container } = render(<DropZone {...defaultProps} />);

    const file = new File(['test'], 'test.txt', { type: 'text/plain' });

    // Get the hidden file input directly using querySelector on container
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    // Use userEvent to upload file directly to the hidden input
    const user = userEvent.setup();
    await user.upload(input, file);

    // Wait for the file list to appear
    await waitFor(() => {
      expect(screen.getByText('Selected Files (1)')).toBeInTheDocument();
    });
  });
});
