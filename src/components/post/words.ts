// What a post's words are set in: its headings, paragraphs and points come
// with their drawings, if they have one (drawings/).
import ProseTable from '../ProseTable.astro';
import Heading2 from './drawings/Heading2.astro';
import Heading3 from './drawings/Heading3.astro';
import Paragraph from './drawings/Paragraph.astro';
import Point from './drawings/Point.astro';

export const POST_WORDS = { table: ProseTable, h2: Heading2, h3: Heading3, p: Paragraph, li: Point };
