import { EventEmitter } from 'node:events';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  cleanupTestModule,
  resetTestModule,
  TEST_MODULE_PATH as testModulePath,
} from './helpers/module-setup.js';
import { NodeGyp } from '../lib/module-type/node-gyp/node-gyp.js';
import { Rebuilder } from '../lib/rebuild.js';

describe('node-gyp', () => {
  describe('buildArgs', () => {
    beforeAll(async () => await resetTestModule(testModulePath, false));
    afterAll(async () => await cleanupTestModule(testModulePath));

    function nodeGypArgsForElectronVersion(electronVersion: string): Promise<string[]> {
      const rebuilder = new Rebuilder({
        buildPath: testModulePath,
        electronVersion: electronVersion,
        lifecycle: new EventEmitter(),
      });
      const nodeGyp = new NodeGyp(rebuilder, testModulePath);
      return nodeGyp.buildArgs([]);
    }

    describe('sufficiently old Electron versions which lack a bundled config.gypi', () => {
      it('adds --force-process-config for < 14', async () => {
        const args = await nodeGypArgsForElectronVersion('12.0.0');
        expect(args).toContain('--force-process-config');
      });

      it('adds --force-process-config for between 14.0.0 and < 14.2.0', async () => {
        const args = await nodeGypArgsForElectronVersion('14.1.0');
        expect(args).toContain('--force-process-config');
      });

      it('adds --force-process-config for versions between 15.0.0 and < 15.3.0', async () => {
        const args = await nodeGypArgsForElectronVersion('15.2.0');
        expect(args).toContain('--force-process-config');
      });
    });

    describe('for sufficiently new Electron versions', () => {
      it('does not add --force-process-config for ^14.2.0', async () => {
        const args = await nodeGypArgsForElectronVersion('14.2.0');
        expect(args).not.toContain('--force-process-config');
      });

      it('does not add --force-process-config for ^15.3.0', async () => {
        const args = await nodeGypArgsForElectronVersion('15.3.0');
        expect(args).not.toContain('--force-process-config');
      });

      it('does not add --force-process-config for >= 16.0.0', async () => {
        const args = await nodeGypArgsForElectronVersion('16.0.0-alpha.1');
        expect(args).not.toContain('--force-process-config');
      });
    });

    it.each([
      ['armv7l', 'arm'],
      ['arm64', 'arm64'],
      ['x64', 'x64'],
    ])('passes %s to node-gyp as %s', async (arch, expected) => {
      const rebuilder = new Rebuilder({
        buildPath: testModulePath,
        electronVersion: '30.1.0',
        lifecycle: new EventEmitter(),
        arch,
      });
      const args = await new NodeGyp(rebuilder, testModulePath).buildArgs([]);
      expect(args.filter((arg) => arg.startsWith('--arch='))).toEqual([`--arch=${expected}`]);
    });

    describe('jobs', () => {
      it('adds --jobs when jobs is set', async () => {
        const rebuilder = new Rebuilder({
          buildPath: testModulePath,
          electronVersion: '16.0.0',
          lifecycle: new EventEmitter(),
          jobs: 4,
        });
        const nodeGyp = new NodeGyp(rebuilder, testModulePath);
        const args = await nodeGyp.buildArgs([]);
        expect(args).toContain('--jobs=4');
      });

      it('does not add --jobs when jobs is unset', async () => {
        const args = await nodeGypArgsForElectronVersion('16.0.0');
        expect(args.some((arg) => arg.startsWith('--jobs'))).toBe(false);
      });
    });

    describe('cross-compilation', () => {
      it('throws error early if platform mismatch', async () => {
        let platform: NodeJS.Platform = 'darwin';

        // we're verifying platform mismatch error throwing, not `rebuildModule` rebuilding.
        if (process.platform === platform) {
          platform = 'win32';
        }

        const rebuilder = new Rebuilder({
          buildPath: testModulePath,
          electronVersion: '15.3.0',
          lifecycle: new EventEmitter(),
          platform,
        });
        const nodeGyp = new NodeGyp(rebuilder, testModulePath);

        await expect(nodeGyp.rebuildModule()).rejects.toThrow(
          'node-gyp does not support cross-compiling native modules from source.',
        );
      });
    });
  });
});
