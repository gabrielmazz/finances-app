import release from '../public/lumus-release.json';
import { releaseLabel, type AppRelease } from '@/domain/appRelease';
export const CURRENT_APP_RELEASE: AppRelease = release;
export const APP_RELEASE_LABEL = releaseLabel(CURRENT_APP_RELEASE);
