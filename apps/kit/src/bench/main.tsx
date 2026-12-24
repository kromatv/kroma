import '@kromatv/ui/css';
import { discoverVite } from '@kromatv/workbench';
import { createRoot } from 'react-dom/client';
import { KitBench } from './bench.component';
import type { BenchReport } from './report';
import { scenesOf } from './scenes';

const stories = discoverVite(import.meta.glob('#ui/**/*.story.mdx', { eager: true }));

const scenes = scenesOf(stories, new URLSearchParams(location.search).get('only') ?? '');

const root = document.getElementById('root');
if (!root) {
  throw new Error('KROMA bench: #root element not found');
}

const layOut = () => root.scrollHeight;

async function send(report: BenchReport): Promise<void> {
  await fetch('/report', { method: 'POST', body: JSON.stringify(report) });
  location.replace('/');
}

createRoot(root).render(<KitBench scenes={scenes} layOut={layOut} onReport={send} />);
