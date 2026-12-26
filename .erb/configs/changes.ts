import { execFileSync } from 'child_process';
import webpackPaths from './webpack.paths';

/** The last commits, newest first, for the changelog in Settings */
export default function lastChanges(count = 40) {
  try {
    return execFileSync(
      'git',
      ['log', `-${count}`, '--no-merges', '--format=%as %s'],
      {
        cwd: webpackPaths.rootPath,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      },
    )
      .trim()
      .split('\n')
      .map((line) => ({ day: line.slice(0, 10), text: line.slice(11) }));
  } catch {
    // Without git, or not in a checkout: there is no changelog then
    return [];
  }
}
