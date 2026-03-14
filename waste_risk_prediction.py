import os
import mysql.connector
import pandas as pd

# -----------------------------
# DATABASE CONNECTION
# -----------------------------
conn = mysql.connector.connect(
    host=os.getenv("DB_HOST", "localhost"),
    user=os.getenv("DB_USER", "root"),
    password=os.getenv("DB_PASSWORD", "6544"),
    database=os.getenv("DB_NAME", "food_waste_mvp"),
    port=int(os.getenv("DB_PORT", "3306"))
)

cursor = conn.cursor()

# -----------------------------
# GET INVENTORY + FORECAST DATA
# -----------------------------
query = """
SELECT 
    i.id AS item_id,
    i.quantity AS stock_quantity,
    f.predicted_quantity
FROM inventory i
JOIN demand_forecast f
ON i.id = f.item_id
"""

df = pd.read_sql(query, conn)

if df.empty:
    print("No forecast data found.")
    exit()

print("\nWaste Risk Analysis\n")

for index, row in df.iterrows():

    item = int(row["item_id"])
    stock = float(row["stock_quantity"])
    demand = float(row["predicted_quantity"])

    if demand == 0:
        risk_score = stock
    else:
        risk_score = stock / demand

    # -----------------------------
    # CLASSIFY RISK
    # -----------------------------
    if risk_score > 3:
        risk_level = "HIGH"
    elif risk_score > 1.5:
        risk_level = "MEDIUM"
    else:
        risk_level = "LOW"

    print(f"Item {item} | Stock: {stock} | Demand: {demand} | Risk: {risk_level}")

    # -----------------------------
    # SAVE TO DATABASE
    # -----------------------------
    cursor.execute("""
        INSERT INTO waste_risk_predictions
        (item_id, stock_quantity, predicted_demand, risk_level, risk_score)
        VALUES (%s,%s,%s,%s,%s)
    """, (item, stock, demand, risk_level, risk_score))

conn.commit()

cursor.close()
conn.close()

print("\nRisk predictions saved!")
