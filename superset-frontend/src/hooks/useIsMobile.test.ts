/**
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */
import { act, renderHook } from '@testing-library/react';
import { createWrapper } from 'spec/helpers/testing-library';
import { useIsMobile } from './useIsMobile';

jest.mock('@superset-ui/core', () => ({
  ...jest.requireActual('@superset-ui/core'),
  isFeatureEnabled: jest.fn(),
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { isFeatureEnabled } = require('@superset-ui/core');

type ChangeListener = (event: MediaQueryListEvent) => void;

/**
 * Builds a `MediaQueryList` double whose `change` listeners can be fired on
 * demand. When `legacy` is true it omits `addEventListener` /
 * `removeEventListener` to emulate Safari < 14.
 */
function createMediaQueryList(matches: boolean, legacy = false) {
  const listeners = new Set<ChangeListener>();
  const mediaQueryList = {
    matches,
    media: '',
    onchange: null,
    addEventListener: legacy
      ? undefined
      : jest.fn((_: string, listener: ChangeListener) => {
          listeners.add(listener);
        }),
    removeEventListener: legacy
      ? undefined
      : jest.fn((_: string, listener: ChangeListener) => {
          listeners.delete(listener);
        }),
    addListener: jest.fn((listener: ChangeListener) => {
      listeners.add(listener);
    }),
    removeListener: jest.fn((listener: ChangeListener) => {
      listeners.delete(listener);
    }),
    dispatchEvent: jest.fn(),
  };
  const emitChange = (nextMatches: boolean) => {
    mediaQueryList.matches = nextMatches;
    listeners.forEach(listener =>
      listener({ matches: nextMatches } as MediaQueryListEvent),
    );
  };
  return { mediaQueryList, emitChange, listeners };
}

const originalMatchMedia = window.matchMedia;

function mockMatchMedia(mediaQueryList: object) {
  const matchMedia = jest.fn(() => mediaQueryList as MediaQueryList);
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: matchMedia,
  });
  return matchMedia;
}

const renderUseIsMobile = () =>
  renderHook(() => useIsMobile(), { wrapper: createWrapper() });

afterEach(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: originalMatchMedia,
  });
  jest.clearAllMocks();
});

test('returns false and never subscribes when the feature flag is disabled', () => {
  isFeatureEnabled.mockReturnValue(false);
  const { mediaQueryList } = createMediaQueryList(true);
  const matchMedia = mockMatchMedia(mediaQueryList);

  const { result } = renderUseIsMobile();

  expect(result.current).toBe(false);
  expect(matchMedia).not.toHaveBeenCalled();
  expect(mediaQueryList.addEventListener).not.toHaveBeenCalled();
});

test('returns true on the initial render when the mobile viewport matches', () => {
  isFeatureEnabled.mockReturnValue(true);
  const { mediaQueryList } = createMediaQueryList(true);
  const matchMedia = mockMatchMedia(mediaQueryList);

  const { result } = renderUseIsMobile();

  expect(result.current).toBe(true);
  expect(matchMedia).toHaveBeenCalledWith('(max-width: 767px)');
  expect(mediaQueryList.addEventListener).toHaveBeenCalledWith(
    'change',
    expect.any(Function),
  );
});

test('updates when the media query change event fires', () => {
  isFeatureEnabled.mockReturnValue(true);
  const { mediaQueryList, emitChange } = createMediaQueryList(false);
  mockMatchMedia(mediaQueryList);

  const { result } = renderUseIsMobile();
  expect(result.current).toBe(false);

  act(() => emitChange(true));
  expect(result.current).toBe(true);

  act(() => emitChange(false));
  expect(result.current).toBe(false);
});

test('removes the change listener on unmount', () => {
  isFeatureEnabled.mockReturnValue(true);
  const { mediaQueryList, listeners } = createMediaQueryList(true);
  mockMatchMedia(mediaQueryList);

  const { unmount } = renderUseIsMobile();
  expect(listeners.size).toBe(1);

  unmount();

  expect(mediaQueryList.removeEventListener).toHaveBeenCalledWith(
    'change',
    expect.any(Function),
  );
  expect(listeners.size).toBe(0);
});

test('falls back to addListener/removeListener when addEventListener is missing', () => {
  isFeatureEnabled.mockReturnValue(true);
  const { mediaQueryList, emitChange, listeners } = createMediaQueryList(
    false,
    true,
  );
  mockMatchMedia(mediaQueryList);

  const { result, unmount } = renderUseIsMobile();

  expect(mediaQueryList.addListener).toHaveBeenCalledWith(expect.any(Function));
  expect(result.current).toBe(false);

  act(() => emitChange(true));
  expect(result.current).toBe(true);

  unmount();

  expect(mediaQueryList.removeListener).toHaveBeenCalledWith(
    expect.any(Function),
  );
  expect(listeners.size).toBe(0);
});
