import type { Preview } from '@storybook/react-vite';
import { ThemeProvider } from '../src/context/ThemeContext';
import { PaletteProvider } from '../src/context/PaletteContext';
import '../src/index.css';

const preview: Preview = {
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    a11y: {
      test: 'todo',
    },
  },
  decorators: [
    (Story) => (
      <ThemeProvider>
        <PaletteProvider>
          <Story />
        </PaletteProvider>
      </ThemeProvider>
    ),
  ],
};

export default preview;