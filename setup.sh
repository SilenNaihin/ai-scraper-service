#!/bin/bash

# e2e-agentic-company Setup Script
# Complete system setup with guided configuration

set -e  # Exit on any error

echo "🚀 Starting e2e-agentic-company setup..."
echo "This will set up both the Python scraper service and TypeScript processing pipeline."
echo

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

print_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

# Function to prompt for input with default value
prompt_with_default() {
    local prompt="$1"
    local default="$2"
    local result
    
    if [ -n "$default" ]; then
        read -p "$prompt [$default]: " result
        echo "${result:-$default}"
    else
        read -p "$prompt: " result
        echo "$result"
    fi
}

# Function to prompt for yes/no with default
prompt_yes_no() {
    local prompt="$1"
    local default="$2"
    local result
    
    while true; do
        if [ "$default" = "y" ]; then
            read -p "$prompt [Y/n]: " result
            result="${result:-y}"
        else
            read -p "$prompt [y/N]: " result
            result="${result:-n}"
        fi
        
        case "$result" in
            [Yy]* ) echo "y"; break;;
            [Nn]* ) echo "n"; break;;
            * ) echo "Please answer yes or no.";;
        esac
    done
}

# Function to prompt for password securely
prompt_password() {
    local prompt="$1"
    local result
    echo -n "$prompt: "
    read -s result
    echo
    echo "$result"
}

# Check prerequisites
echo "📋 Checking prerequisites..."

# Check Node.js
if ! command -v node &> /dev/null; then
    print_error "Node.js is not installed."
    echo "Please install Node.js v18+ from https://nodejs.org/"
    echo "Current recommended version: v20.x or v25.x"
    exit 1
fi

NODE_VERSION=$(node --version | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    print_error "Node.js version is too old ($NODE_VERSION). Please upgrade to v18+."
    exit 1
fi

print_status "Node.js $(node --version) found"

# Check npm
if ! command -v npm &> /dev/null; then
    print_error "npm is not installed."
    exit 1
fi

print_status "npm $(npm --version) found"

# Check Python
if ! command -v python3 &> /dev/null; then
    print_error "Python 3 is not installed."
    echo "Please install Python 3.8+ from https://python.org/"
    exit 1
fi

PYTHON_VERSION=$(python3 --version | cut -d' ' -f2 | cut -d'.' -f1-2)
print_status "Python $PYTHON_VERSION found"

# Check UV package manager
if ! command -v uv &> /dev/null; then
    print_error "UV package manager is not installed."
    echo "Please install UV first: https://docs.astral.sh/uv/"
    echo "Run: curl -LsSf https://astral.sh/uv/install.sh | sh"
    exit 1
fi

print_status "UV $(uv --version | cut -d' ' -f2) found"

echo

# Set up Python scraper service
echo "🐍 Setting up Python scraper service..."
if [ -d "job_scraper_server" ]; then
    cd job_scraper_server
    
    # Check if setup script exists
    if [ -f "setup.sh" ]; then
        print_info "Running job_scraper_server setup script..."
        chmod +x setup.sh
        
        # Set flag to prevent the scraper setup from starting the server
        export CALLED_FROM_MAIN_SETUP=1
        
        # Run the scraper setup script
        if ./setup.sh; then
            print_status "Python scraper service setup completed"
        else
            print_error "Python scraper service setup failed"
            exit 1
        fi
    else
        print_error "job_scraper_server/setup.sh not found"
        echo "The scraper setup script is required for proper configuration."
        exit 1
    fi
    
    cd ..
else
    print_error "job_scraper_server directory not found"
    exit 1
fi

echo

# Set up TypeScript application
echo "📦 Setting up TypeScript application..."

# Install npm dependencies
print_info "Installing npm dependencies..."
if npm install; then
    print_status "npm dependencies installed"
else
    print_error "Failed to install npm dependencies"
    exit 1
fi

echo

# Configure environment variables
echo "🔑 Configuring environment variables..."

if [ ! -f ".env" ]; then
    if [ -f "example.env" ]; then
        cp example.env .env
        print_status "Created .env from example.env"
    else
        print_error "example.env not found"
        exit 1
    fi
else
    print_info ".env already exists"
fi

# Check if .env needs configuration
if grep -q "your-.*-api-key-here" .env; then
    echo
    print_warning "Your .env file contains placeholder values."
    
    configure_env=$(prompt_yes_no "Would you like to configure API keys now?" "y")
    
    if [ "$configure_env" = "y" ]; then
        echo
        echo "🔧 API Key Configuration"
        echo "You'll need these API keys to run the complete system:"
        echo "- OpenAI: LLM processing (~$0.50-2 per job batch)"
        echo "- Brave Search: Web search (2000 free searches/month)"
        echo "- Apollo.io: People search (50 free searches/month)"
        echo "- Slack Webhook: Error notifications (optional)"
        echo
        
        # OpenAI API Key
        echo "1. OpenAI API Key"
        echo "   Get it at: https://platform.openai.com/api-keys"
        openai_key=$(prompt_with_default "OpenAI API Key" "")
        if [ -n "$openai_key" ]; then
            sed -i.bak "s/your-openai-api-key-here/$openai_key/" .env
            print_status "OpenAI API key configured"
        fi
        
        echo
        
        # Brave Search API Key
        echo "2. Brave Search API Key"
        echo "   Get it at: https://api.search.brave.com/app/keys"
        brave_key=$(prompt_with_default "Brave Search API Key" "")
        if [ -n "$brave_key" ]; then
            sed -i.bak "s/your-brave-search-api-key-here/$brave_key/" .env
            print_status "Brave Search API key configured"
        fi
        
        echo
        
        # Apollo API Key
        echo "3. Apollo.io API Key"
        echo "   Get it at: https://app.apollo.io/api"
        apollo_key=$(prompt_with_default "Apollo.io API Key" "")
        if [ -n "$apollo_key" ]; then
            sed -i.bak "s/your-apollo-api-key-here/$apollo_key/" .env
            print_status "Apollo.io API key configured"
        fi
        
        echo
        
        # Slack Webhook (optional)
        slack_webhook=$(prompt_with_default "Slack Webhook URL (optional)" "")
        if [ -n "$slack_webhook" ]; then
            sed -i.bak "s/your-slack-webhook-url-here/$slack_webhook/" .env
            print_status "Slack webhook configured"
        fi
        
        # Clean up backup files
        rm -f .env.bak
        
        print_status "Environment configuration completed"
    else
        print_warning "You'll need to edit .env manually before running the system"
    fi
else
    print_status "Environment variables appear to be configured"
fi

echo

# Build the TypeScript application
echo "🔨 Building TypeScript application..."
if npm run build; then
    print_status "TypeScript build completed"
else
    print_error "TypeScript build failed"
    exit 1
fi

echo

# Final setup completion
echo "🎉 Setup completed successfully!"
echo

# Offer to start both services now
start_services=$(prompt_yes_no "Would you like to start both services now?" "y")

if [ "$start_services" = "y" ]; then
    echo
    print_info "Starting both services..."
    
    # Start Python scraper service in background
    echo "🐍 Starting Python scraper service..."
    cd job_scraper_server
    uv run python src/server.py &
    SCRAPER_PID=$!
    cd ..
    
    # Give scraper time to start
    sleep 3
    
    # Start TypeScript application in background  
    echo "📦 Starting TypeScript application..."
    npm start &
    APP_PID=$!
    
    # Give both services time to initialize
    sleep 5
    
    echo
    print_status "Both services are starting up!"
    echo
    echo "🔗 Service URLs:"
    echo "   - Python scraper: http://localhost:8000"  
    echo "   - TypeScript app:  http://localhost:4000"
    echo
    echo "🧪 Test the complete pipeline:"
    echo "   curl -X POST http://localhost:4000/run-pipeline-for-query \\"
    echo "     -H \"Content-Type: application/json\" \\"  
    echo "     -d '{\"user_input\": \"remote React developer jobs posted today\"}'"
    echo
    echo "🛑 To stop services:"
    echo "   kill $SCRAPER_PID $APP_PID"
    echo
    
    # Keep services running
    print_info "Services are running in the background. Press Ctrl+C to stop this script (services will continue)."
    
    # Wait for user to stop
    trap "echo; print_info 'Setup script stopped. Services are still running.'; exit 0" INT
    while true; do
        sleep 1
    done
    
else
    echo
    echo "📝 To start services manually:"
    echo
    echo "Terminal 1 - Python scraper service:"
    echo "   cd job_scraper_server && uv run python src/server.py"
    echo
    echo "Terminal 2 - TypeScript application:"  
    echo "   npm start"
    echo
    echo "🔗 Service URLs:"
    echo "   - Python scraper: http://localhost:8000"
    echo "   - TypeScript app:  http://localhost:4000"
    echo
fi

# Show any remaining configuration warnings
if grep -q "your-.*-api-key-here" .env 2>/dev/null; then
    echo
    print_warning "Some API keys still need configuration in .env"
fi

if grep -q "your-proxy-url-here" job_scraper_server/private_config/proxy_config.json 2>/dev/null; then
    echo  
    print_warning "Proxy settings need configuration in job_scraper_server/private_config/proxy_config.json"
    echo "   Get free proxies at: https://www.webshare.io/"
fi

echo
print_status "Setup complete! 🚀"
