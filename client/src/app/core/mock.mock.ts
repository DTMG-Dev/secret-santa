import { HttpInterceptorFn } from '@angular/common/http';
import { installMockHelpers as install, mockBackendInterceptor } from './mock-backend.interceptor';

export const mockInterceptors: HttpInterceptorFn[] = [mockBackendInterceptor];
export const installMockHelpers = install;
export const mockLoginHint: string | null = 'Mock mode: sign in with admin / santa-demo-pass';
