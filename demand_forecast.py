import os
import mysql.connector
import pandas as pd
import datetime

from sklearn.ensemble import RandomForestRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error

# -----------------------------
# MYSQL CONNECTION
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
# FETCH SALES DATA (DAILY TOTAL)
# -----------------------------
query = """
SELECT 
    item_id,
    SUM(quantity) AS quantity,
    sale_date
FROM sales
WHERE sale_date IS NOT NULL
GROUP BY item_id, sale_date
ORDER BY sale_date
"""

df = pd.read_sql(query, conn)

if df.empty:
    print("No sales data found.")
    exit()

# -----------------------------
# FEATURE ENGINEERING
# -----------------------------
df['sale_date'] = pd.to_datetime(df['sale_date'])

df['day_of_week'] = df['sale_date'].dt.weekday
df['month'] = df['sale_date'].dt.month
df['day_of_month'] = df['sale_date'].dt.day

df['is_weekend'] = df['day_of_week'].isin([5,6]).astype(int)

# remove extreme outliers
df['quantity'] = df['quantity'].clip(upper=500)

# -----------------------------
# PREPARE DATA
# -----------------------------
X = df[['item_id','day_of_week','month','day_of_month','is_weekend']]
X = pd.get_dummies(X, columns=['item_id'])

y = df['quantity']

# -----------------------------
# TRAIN TEST SPLIT
# -----------------------------
X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.2,
    random_state=42
)

# -----------------------------
# TRAIN MODEL
# -----------------------------
model = RandomForestRegressor(
    n_estimators=100,
    random_state=42
)

model.fit(X_train, y_train)

# -----------------------------
# EVALUATE MODEL
# -----------------------------
preds = model.predict(X_test)

mae = mean_absolute_error(y_test, preds)

print("Model MAE:", round(mae,2))

# -----------------------------
# FORECAST TOMORROW
# -----------------------------
tomorrow = datetime.date.today() + datetime.timedelta(days=1)

tomorrow_day = tomorrow.weekday()
tomorrow_month = tomorrow.month
tomorrow_dom = tomorrow.day
is_weekend = 1 if tomorrow_day in [5,6] else 0

unique_items = df['item_id'].unique()

# remove previous forecast for that day
cursor.execute(
    "DELETE FROM demand_forecast WHERE forecast_date=%s",
    (tomorrow,)
)

print("\nDemand Forecast for", tomorrow)

for item in unique_items:

    X_pred = pd.DataFrame({
        'item_id':[item],
        'day_of_week':[tomorrow_day],
        'month':[tomorrow_month],
        'day_of_month':[tomorrow_dom],
        'is_weekend':[is_weekend]
    })

    X_pred = pd.get_dummies(X_pred, columns=['item_id'])

    X_pred = X_pred.reindex(
        columns=X_train.columns,
        fill_value=0
    )

    pred = model.predict(X_pred)[0]

    predicted_qty = float(max(round(pred,2),0))

    print(f"Item {item}: {predicted_qty} units")

    cursor.execute("""
        INSERT INTO demand_forecast
        (item_id, predicted_quantity, forecast_date)
        VALUES (%s,%s,%s)
    """, (int(item), predicted_qty, tomorrow))

# -----------------------------
# SAVE FORECAST
# -----------------------------
conn.commit()

cursor.close()
conn.close()

print("\nDemand forecast saved successfully!")
