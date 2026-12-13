/**
 * Main App component
 */

import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { ConversionWorkspace } from './components/ConversionWorkspace';

function App() {
  return (
    <div className="flex min-h-screen flex-col bg-neutral-50">
      <Header />
      <ConversionWorkspace />
      <Footer />
    </div>
  );
}

export default App;
