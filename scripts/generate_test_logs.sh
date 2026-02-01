#!/bin/bash

LOG_FILE="$HOME/test_ssh_log.log"

echo "Generating logs to $LOG_FILE..."
echo "Press Ctrl+C to stop."

# Create file if it doesn't exist
touch "$LOG_FILE"

counter=1
while true; do
  timestamp=$(date "+%Y-%m-%d %H:%M:%S")
  
  # ANSI Color Codes
  RED='\033[0;31m'
  GREEN='\033[0;32m'
  YELLOW='\033[0;33m'
  BLUE='\033[0;34m'
  CYAN='\033[0;36m'
  NC='\033[0m' # No Color

  # Random log level
  r=$(( $RANDOM % 100 ))
  if [ $r -lt 5 ]; then 
    level="FATAL"
    color=$RED
  elif [ $r -lt 15 ]; then 
    level="ERROR"
    color=$RED
  elif [ $r -lt 30 ]; then 
    level="WARN"
    color=$YELLOW
  elif [ $r -lt 60 ]; then 
    level="INFO"
    color=$GREEN
  else 
    level="DEBUG"
    color=$BLUE
  fi

  log_msg="[$timestamp] [${color}${level}${NC}] Log entry #$counter - This is a test message generated for SSH tailing."
  
  # Write to file and output to screen (tee handles stdout)
  # process replacement >(sed ...) could work to strip colors for file if desired, 
  # but user asked for ansi codes "in the log" implying they want to see it or test the viewer's parsing.
  # If they want the file to have codes (so viewer can parse), we keep them.
  # The viewer likely needs to handle ANSI codes.
  echo -e "$log_msg" | tee -a "$LOG_FILE" | tee -a "app.log"
  
  ((counter++))
  sleep 1
done
