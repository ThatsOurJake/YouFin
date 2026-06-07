You are implementing a full UI redesign of the YouFin web application. YouFin is a desktop-focused tool that fetches YouTube video or playlist metadata and allows the user to organise videos into seasons, edit episode details, and generate NFO files for use with media servers like Jellyfin and Plex. Below is a complete specification of the new design. Do not use markdown formatting in your output files. Implement everything exactly as described.


COLOUR PALETTE

The application uses a light mode palette with a navy and violet accent scheme.

Surface background: #f8fafc
Panel background: #f1f5f9
Elevated/border background: #e2e8f0
Muted text: #64748b
Primary text: #0f172a
Accent (hover states, active indicators, logo): #7c3aed
Action (primary buttons, active selection): #6d28d9
Action button text: #ffffff
Warning: #d97706
Warning background: #fef3c7
Danger: #dc2626
Danger background: #fee2e2
Success: #059669
Success background: #d1fae5
Border default: #e2e8f0
Border subtle: #f1f5f9

Apply these as CSS custom properties on :root so they can be referenced throughout the application. Replace all existing colour values with these tokens.


OVERALL LAYOUT

The application must fill exactly 100vh with no overflow on the outer shell. The layout consists of three vertical sections: a top header bar, a main content area, and a bottom footer bar. The header and footer take their natural height. The main content area uses flex-grow to fill all remaining vertical space. No part of the outer shell scrolls. The header and footer are not sticky because the layout is already fixed to the viewport.


HEADER

The header contains the YouFin wordmark on the left and navigation links on the right. The active navigation link uses the accent colour #7c3aed with an underline. The header has a bottom border using the default border colour and a white or surface background. Height is natural based on padding of approximately 12px 24px.


FOOTER

The footer sits at the bottom of the viewport as part of the fixed layout. It is not sticky. It contains on the left side a live text summary showing the count of sorted videos, unsorted videos, and any skipped videos using appropriate colours from the palette. Warning colour is used for the unsorted count. On the right side it contains a Save Draft button using a default outlined style and a Review Plan button using the action colour #6d28d9 with white text. The Review Plan button is disabled and visually muted when zero videos have been sorted. The footer has a top border and surface background with padding of approximately 8px 24px. There are no badges or status indicators in the fetch bar above relating to sorted or unsorted counts as these live only in the footer.


FETCH BAR AND STATUS

At the top of the main content area, above the three column layout, there is a fetch bar containing a full-width URL text input and a Fetch Metadata button using the action colour. Below the fetch bar, when metadata has been successfully loaded, a compact inline success indicator is shown. This should not be a large card. A small green dot or icon with the text Metadata loaded in small muted text is sufficient. This entire top section has its own padding and a bottom border separating it from the three column area below.


MAIN CONTENT AREA — THREE COLUMN LAYOUT

Below the fetch bar the remaining space is divided into three columns using CSS grid or flexbox with the following proportions. Column one is fixed at approximately 200px wide. Column two and column three each take an equal share of the remaining space using flex 1. All three columns have a right border between them using the default border colour except the last column. The column area fills all remaining vertical height between the fetch bar and the footer. Columns two and three are independently scrollable using overflow-y auto. Column one has a fixed structure described below and is not fully scrollable as a whole.


COLUMN ONE — SEASON NAVIGATION

Column one has two parts. The top part contains the series metadata fields: series title as an inline editable text input and series year as an inline editable text input. These fields are always visible and do not scroll. They sit above the season list with a bottom border separator. The bottom part is the seasons list. This list has a max-height of approximately 280px and becomes scrollable with overflow-y auto when the season count exceeds that height. Each season is shown as a row with a small coloured dot, the season label, and a right-aligned episode count in muted text. The active season row has a light violet background using a tint of the accent colour and uses the action colour for text. There is a dashed outlined button at the bottom of the season list for adding a new season. Below the seasons list, when a season is active, a contextual season settings panel appears showing an editable label field and an editable NFO folder name field. This panel is inside column one and does not require the user to scroll to the top of the page. The Unsorted entry always appears at the top of the season list above any created seasons, shown with a warning-coloured dot. Its count reflects how many videos have not yet been assigned to a season.


COLUMN TWO — EPISODE LIST

When the Unsorted season is selected in column one, column two shows the unsorted video assignment interface. At the top of column two there is a column header showing the title Unsorted videos with a subtitle instruction. There is a Select All button in the header. Below the header is a scrollable list of video cards. Each video card contains a checkbox on the left, a small thumbnail, the video title, and the upload date. Cards can be individually checked or unchecked. When one or more cards are checked an inline action bar appears at the top of the list above the cards. This action bar shows how many videos are selected and provides buttons to assign them to existing seasons or to create a new season inline. Assigning videos moves them out of Unsorted and into the chosen season.

When a created season is selected in column one, column two shows that season's episode list. At the top of column two the season settings are shown: an editable season label input and an editable NFO folder name input with a small Remove Season button. Below this is the list of episodes in that season. Each episode row shows the episode number, a small thumbnail, the episode title, an active selected state using a light panel background, and a small green checkmark badge if that episode's details have been edited. At the bottom of the episode list there is a dashed button to move more videos into this season. Column two is scrollable.


COLUMN THREE — EPISODE DETAIL EDITOR

Column three shows the detail editor for the currently selected episode. When no episode is selected it shows an empty state with a centred icon and instructional text. When an episode is selected the header of column three shows the current episode reference such as S1 E1 and a Move to Unsorted button on the right in a muted danger style. The editor body contains the following fields in order: episode title as a text input spanning full width, season number and episode number as two inputs side by side in a grid, description as a resizable textarea, a divider, an output filename preview section showing the generated mp4 filename and nfo filename as monospace code-styled read-only tags using the accent colour background tint, and a thumbnail preview image. Column three is scrollable.


MOVIE MODE LAYOUT

When the treatment mode is set to treat as movie the three column layout is replaced by a two column layout. Column one contains the movie metadata form: movie title input, movie year input, description textarea, and treatment mode selector. Column two shows a live output preview panel containing the generated filename, the NFO XML content in a syntax-highlighted monospace code block, and the thumbnail image. The fetch bar and footer remain the same as in the series mode.


SORT-FIRST WORKFLOW

When metadata is first fetched all videos are placed into the Unsorted group. The Unsorted entry is selected by default in column one and column two shows the full list of unassigned videos. The user selects one or more videos using checkboxes and assigns them to a season using the inline action bar. Once assigned, videos appear in that season's episode list. The Review Plan button in the footer is disabled until at least one video has been assigned to a season. Videos remaining in Unsorted at review time are treated as skipped by default but the user may opt them into an Unsorted folder in the review modal.


REVIEW MODAL

The review modal opens from the Review Plan footer button. It must be centred on the screen with a semi-transparent dark backdrop covering the full viewport. The modal has a fixed width of approximately 640px and a max-height of 80vh with internal scrolling. The modal header shows the title Review project plan and a summary line with the series name, year, episode count, and unsorted count. Below the header is a tab bar with three tabs: Episodes, NFO files, and File tree.

The Episodes tab shows the list of all assigned episodes grouped by season with a section heading per season in small uppercase muted text. Each episode row contains a checkbox, a season and episode badge using the action colour background, the episode title, and below it the output mp4 filepath and nfo filepath shown as monospace code tags. Below the assigned episodes there is a clearly separated section labelled Unsorted with a warning colour heading and a brief explanation that these videos will not be processed unless checked. Unsorted video rows are unchecked by default, visually muted, and show only the raw output filepath with no nfo path.

The NFO files tab shows the exact XML content that will be written for the tvshow.nfo, each season.nfo, and each episode nfo file. Each block has a small filename label above it and uses a monospace code block with syntax colouring: element tag names in the action colour and element values in the primary text colour. Skipped or unsorted episodes show a greyed out placeholder block stating that no NFO will be generated.

The File tree tab shows the complete folder and file structure as a monospace tree diagram. Unsorted files appear in an Unsorted subfolder. Files that are unchecked or skipped are shown with reduced opacity and a note that they will be omitted.

The modal footer shows on the left the total episode count, skipped count, and an estimated file size. On the right are a Back to edits button and a Proceed button using the action colour.


TYPOGRAPHY AND SPACING

Use a system sans-serif font stack for all UI text. Use a monospace font stack for all code blocks, file paths, and NFO previews. Base font size is 14px. Column headers and section labels use 10px uppercase with letter spacing. Episode titles and input values use 13px. Muted labels use 11px. Border radius for cards and panels is 8px. Border radius for inputs and buttons is 6px. Border radius for badges is 99px. All inputs use the surface background colour, the default border colour, and primary text colour. Focused inputs show a border colour of the accent colour #7c3aed. Padding inside inputs is 5px 8px.


INTERACTIONS AND STATES

Primary buttons use background #6d28d9 and white text. On hover the background darkens slightly to approximately #5b21b6. Outlined buttons use a transparent background with the default border and primary text. On hover they use the panel background. Disabled buttons use 40 percent opacity and a not-allowed cursor. Active season rows in column one use a background of approximately #ede9fe and text colour #6d28d9. Selected episode rows in column two use the panel background. Selected video cards in the unsorted list use a light violet tint border #c4b5fd and background #ede9fe. The inline action bar that appears on selection uses the success background and success text colour with a green-tinted border.


ACCESSIBILITY

All interactive elements must have visible focus styles using an outline of 2px solid #7c3aed with an offset of 2px. Colour alone must not be the only differentiator for state — use background changes, borders, and text weight changes alongside colour. All form inputs must have associated labels either visible or via aria-label. The review modal must trap focus when open and be dismissible with the Escape key. The modal backdrop click must also close the modal.
