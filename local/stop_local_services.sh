#!/bin/bash
# Stop all local wb_ad services
echo "Stopping wb_ad local services..."

if [ -f /tmp/wb_ad_pids.txt ]; then
    PIDS=$(cat /tmp/wb_ad_pids.txt)
    for PID in $PIDS; do
        echo "  Killing PID $PID..."
        kill $PID 2>/dev/null
    done
    rm /tmp/wb_ad_pids.txt
else
    # Try to find by port
    for PORT in 8000 3000 3001 8080; do
        PID=$(lsof -ti :$PORT 2>/dev/null)
        if [ -n "$PID" ]; then
            echo "  Killing process on port $PORT (PID: $PID)..."
            kill $PID 2>/dev/null
        fi
    done
fi

echo "All services stopped."
