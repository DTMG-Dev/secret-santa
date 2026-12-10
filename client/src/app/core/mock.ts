import { HttpInterceptorFn } from '@angular/common/http';

// Production/dev build: no mock backend. Replaced by mock.mock.ts in the "mock" configuration.
export const mockInterceptors: HttpInterceptorFn[] = [];
export function installMockHelpers(): void {}
export const mockLoginHint: string | null = null;
