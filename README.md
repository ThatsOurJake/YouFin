# YouFin

This project allows the downloading of Youtube videos via ytdlp and organise them into using nfo files for media servers like emby and jellyfin to understand.

## YouTube Cookies

Some age-restricted or sign-in-required YouTube videos need an authenticated
browser session. In **Settings**, paste Netscape `cookies.txt` data exported
from a browser extension that supports this format, then select **Save
Cookies**. YouFin stores this data only in its local app-data directory and
uses it for metadata extraction and queued downloads.

Cookie access is evaluated when metadata is fetched for the URL you provide.
Availability can still depend on the signed-in account, region, video policy,
and current YouTube or yt-dlp behavior.

Select **Clear Saved Cookies** in Settings to remove the locally stored cookie
file. Cookie values are not included in project records, API reads, or
application logs.
