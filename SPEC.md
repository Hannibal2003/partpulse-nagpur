# PartPulse — Nagpur Industrial Spare-Part Blood Bank (Problem 2)

## Core Concept
Zero-inventory SOS network for SMEs in Hingna MIDC, Butibori MIDC, and MIHAN (Nagpur). Factories borrow critical line-stopper parts under a Returnable Swap Challan while PartPulse auto-orders an OEM replacement to the lender's gate.

## 5 Core Modules
1. **Nagpur MIDC Cluster Seed (`data/seed.json`)**:
   - 12 realistic factories across Hingna MIDC, Butibori MIDC, and MIHAN (with Machine-DNA tags like CNC Lathe, Hydraulic Press, 50HP Compressor, Injection Molder), 3 local bearing/hardware dealers, and 2 repair shops (for Tourniquet fallback).
   - Cross-brand SKU compatibility table (e.g., SKF 6205-2RS = FAG 6205-2RSR = NBC 6205-2RS; Gates B52 V-Belt = Fenner B52; Omron E2E-X5ME1 = Autonics PR12-4DN).
2. **Technician SOS Page (`/sos`)**:
   - Mobile-first screen. Upload/capture broken part photo (with ₹10 coin 27mm scale guide overlay) + record or type Marathi/Hindi/English voice note (Web Speech API + text fallback).
   - Calls `/api/analyze-part` -> identifies part, dimensions, brand equivalents, and estimated hourly downtime cost (₹/hr).
   - Triggers Targeted Ping to only the top 5 matching nearby nodes within 5 km.
3. **Factory B Mobile Alert & Shelf-Snap (`/node/[nodeId]`)**:
   - Accessible via QR code from the main screen so a judge can open it on their phone.
   - Polls for incoming SOS alerts; plays an audible alert chime when targeted.
   - Shows Rescue Bonus (18% fee) + Priority Shield + "Auto-Restock Guaranteed" badge.
   - Storekeeper taps "YES, I HAVE IT", snaps/uploads a quick shelf photo, and locks the swap.
4. **Returnable Swap Challan, Auto-Restock & Tourniquet Escalation (`/rescue/[sosId]`)**:
   - Displays live timeline: SOS -> AI Match -> Targeted Ping -> Shelf-Snap Lock -> Runner Dispatched -> Gate OTP Handoff.
   - Auto-generates printable/viewable **Digital Returnable Swap Challan** + **OEM Auto-Restock Order Confirmation** (tracking replacement delivery back to Factory B) + live **Downtime Saved Counter (₹)**.
   - **Tourniquet Escalation**: If no factory/dealer accepts before the countdown hits 0 (7 mins real-world / 15 secs in Demo Speed Mode), automatically escalates to the 2 local repair shops for a tested temporary donor part.
5. **Shadow Index Ingestion (`/shadow-index`)**:
   - Storekeeper uploads a messy photo of a handwritten stock register or spreadsheet; AI extracts parts into an **Encrypted Shadow Index** (shown as masked/hashed to other factories—searchable only by the matchmaker).