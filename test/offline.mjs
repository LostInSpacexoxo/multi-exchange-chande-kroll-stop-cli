// Preload for a reproducible CLI example without external network access.
import { allVenues, end } from './fixtures.mjs';

Date.now = () => end + 123;
allVenues();
