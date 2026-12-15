#!/bin/sh
# Release assets: dashboard-extended-strategy.zip (all modules in the ZIP root, which the
# Marketplace extracts into www/community/ha-dashboard-extended/) plus each module file.
set -eu
rm -f dashboard-extended-strategy.zip
cd dist && zip -X -q ../dashboard-extended-strategy.zip *.js
cd .. && unzip -l dashboard-extended-strategy.zip
