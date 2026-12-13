# ARCHITECTURE.md - SHAPESHIFTER

## Architecture Overview

SHAPESHIFTER is structured as a modular, client-side single-page application (SPA) designed for high performance, maintainability, and extensibility. The architecture follows strict separation of concerns, isolating UI components, hooks, business logic utilities, and type definitions.

---

## Directory Structure & Modules

```
src/
├── components/          # Presentational and container React components
│   - Header.tsx         # Responsive navigation header
│   - Footer.tsx         # Comprehensive footer with links and copyright
│   - DropZone.tsx       # Drag-and-drop file selection and file list viewer
│   - CategoryCard.tsx   # Category cards and grid for file organization
│   - ConversionWorkspace.tsx # Main workspace orchestrating file state
├── hooks/               # Custom reusable React hooks
│   - useFileDrop.ts     # Encapsulates drag-and-drop state, validation, and file list
├── utils/               # Pure business logic and helper functions
│   - fileUtils.ts       # File categorization, size formatting, validation rules
│   - categoryIcons.tsx  # SVG icon definitions for categories
├── types/               # TypeScript type declarations
│   - index.ts           # Core interfaces (FileInfo, FileCategory, CategoryConfig)
├── test/                # Test configuration and setup
│   - setup.ts           # Vitest environment setup
├── App.tsx              # Root layout component
└── main.tsx             # DOM mounting entry point
```

---

## Core Data Models

### `FileInfo`
Represents an ingested file within the workspace:
```ts
export interface FileInfo {
  file: File;
  id: string;
  name: string;
  size: number;
  type: string;
  lastModified: number;
  category: FileCategory;
}
```

### `FileCategory`
The six mandatory conversion categories plus fallback:
```ts
export type FileCategory =
  | 'video'
  | 'audio'
  | 'image'
  | 'document'
  | 'archive'
  | 'utility'
  | 'unknown';
```

---

## State Management & Data Flow

1. **File Ingestion**: Files are accepted via drag-and-drop or file input picker in `DropZone`.
2. **Validation & Categorization**: The `useFileDrop` hook and `fileUtils` validate file sizes and MIME types/extensions, assigning each file to one of the six primary categories.
3. **Workspace State**: `ConversionWorkspace` holds the master array of `FileInfo[]` and passes counts and subsets down to `CategoryGrid` and `CategoryCard`.
4. **Category Filtering**: Selecting a category card filters the displayed file list to show files specific to that category.

---

## Quality & Engineering Standards

- **Strict TypeScript**: Enabled in `tsconfig.json` with `noImplicitAny`, strict null checks, and no unused locals.
- **Component Reusability**: Modular design ensuring components are testable and decoupled.
- **Accessibility (a11y)**: Semantic HTML tags (`<header>`, `<main>`, `<footer>`, `<section>`), proper `aria-*` labels, and keyboard navigation support.
- **Testing**: Comprehensive unit test suite covering utilities and custom hooks using Vitest and React Testing Library.
