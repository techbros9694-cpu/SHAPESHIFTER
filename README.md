# SHAPESHIFTER - Professional File Conversion Workspace

SHAPESHIFTER is a professional, high-performance file conversion workspace built with React 18, TypeScript, Vite, and Tailwind CSS. It provides a clean, responsive interface for managing and organizing files across six primary categories without requiring server uploads.

## Tech Stack

- **Framework**: React 18 (with TypeScript)
- **Build Tool**: Vite
- **Styling**: Tailwind CSS
- **Testing**: Vitest & Testing Library
- **Linting & Formatting**: ESLint & Prettier

## Project Structure

```
src/
├── assets/          # Static assets and images
├── components/      # React components (Header, Footer, DropZone, CategoryCard, etc.)
├── hooks/           # Custom React hooks (useFileDrop, etc.)
├── styles/          # Global styles and Tailwind configuration
├── types/           # TypeScript interface and type definitions
├── utils/           # Utility functions (file categorization, validation, etc.)
├── App.tsx          # Root application component
└── main.tsx         # Application entry point
```

## Getting Started

### Prerequisites

- Node.js 18+ installed and available in PATH.
- npm installed.

### Installation

```bash
npm install
```

### Development

Start the development server with HMR:

```bash
npm run dev
```

### Building for Production

Build the optimized production bundle:

```bash
npm run build
```

### Testing

Run unit tests with Vitest:

```bash
npm run test
```

### Linting & Formatting

Check code style and lint errors:

```bash
npm run lint
```

Format code with Prettier:

```bash
npm run format
```

## Features

- **Professional SaaS Interface**: Clean white/light neutral background with subtle blue accents and responsive design.
- **Drag & Drop Workspace**: Robust file selection area supporting multiple file drops and click-to-browse.
- **File Information Display**: Displays filenames, file sizes, and categories instantly.
- **Six Category Cards**: Organized management for Video, Audio, Images, Documents, Archives, and Utilities.
- **Strict TypeScript & Testing**: Fully typed codebase with comprehensive unit tests for core utilities and components.
