#!/bin/sh
# Start the bundled logger service in the background before nginx takes over.
node /app/index.js &
