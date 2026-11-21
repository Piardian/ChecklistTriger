import json
import re

with open("scratch_entries.json", encoding="utf-8") as f:
    entries = json.load(f)

# Let's inspect user outcome patterns
user_r_list = []
bot_r_list = []

for e in entries:
    num = e["num"]
    ut = e["user_text"]
    bt = e["bot_text"]
    
    # Determine User R
    # Look for R indications
    # Cases:
    # STOP / ZARAR -> -1.0R (or check if specified e.g. -0.5R or -1.0R)
    # TP / KÂR -> positive R (e.g. +2.0R, +1.5R, +0.5R, +2.32R, +1.62R)
    # BE / BAŞABAŞ / GİRİLMEDİ / PAS / KORUNDU / EXPIRED -> 0.0R
    
    u_r = 0.0
    u_status = "NO_ENTRY"
    
    # Check stop
    if "STOP" in ut.upper() or "ZARAR" in ut.upper() or "-1.0R" in ut or "-1R" in ut:
        if "ÖNLENDİ" in ut or "KORUNDU" in ut or "KURTARILDI" in ut:
            u_r = 0.0
            u_status = "AVERTED_LOSS"
        else:
            u_r = -1.0
            u_status = "STOP"
            # check if partial stop
            if "-0.5R" in ut:
                u_r = -0.5
    elif "TP" in ut.upper() or "KÂR" in ut.upper() or "KAZANÇ" in ut.upper():
        u_status = "WIN"
        # Find R value: e.g. +2.32R, +1.62R, +1.50R, +0.50R, +2.0R
        r_matches = re.findall(r'([+-]?\d+(?:\.\d+)?)\s*R', ut)
        # Check explicit net or take max positive
        if "+1.62R" in ut:
            u_r = 1.62
        elif "+2.32R" in ut:
            u_r = 2.32
        elif "+1.50R" in ut or "+1.5R" in ut:
            u_r = 1.50
        elif "+0.50R" in ut or "+0.5R" in ut:
            u_r = 0.50
        elif "+2.0R" in ut or "+2R" in ut:
            u_r = 2.0
        elif "+1.0R" in ut or "+1R" in ut:
            u_r = 1.0
        elif "+3.0R" in ut or "+3R" in ut:
            u_r = 3.0
        elif r_matches:
            # find positive numbers
            pos = [float(x) for x in r_matches if float(x) > 0]
            if pos:
                u_r = pos[0]
            else:
                u_r = 1.0
    elif "BE" in ut.upper() or "BAŞABAŞ" in ut.upper():
        u_r = 0.0
        u_status = "BE"
    elif "GİRİLMEDİ" in ut.upper() or "PAS" in ut.upper() or "DELDI GEÇTI" in ut.upper() or "KUTUYA GELMEDI" in ut.upper():
        u_r = 0.0
        u_status = "NO_ENTRY"
    else:
        u_r = 0.0
        u_status = "OTHER"

    # Bot R
    b_r = 0.0
    b_status = "EXPIRED"
    if "STOP" in bt.upper() or "-1.0R" in bt or "-1R" in bt:
        b_r = -1.0
        b_status = "STOP"
    elif "TP" in bt.upper() or "KÂR" in bt.upper() or "+2.0R" in bt or "+2R" in bt:
        b_status = "WIN"
        b_r = 2.0
    elif "EXPIRED" in bt.upper() or "TETİKLENMEDİ" in bt.upper() or "0 R" in bt:
        b_r = 0.0
        b_status = "EXPIRED"
        
    user_r_list.append((num, u_status, u_r, ut))
    bot_r_list.append((num, b_status, b_r, bt))

# Let's inspect all classified entries to verify accuracy
with open("classified_trades.json", "w", encoding="utf-8") as f:
    json.dump({"user": user_r_list, "bot": bot_r_list}, f, ensure_ascii=False, indent=2)

print("Classified trades saved.")
