truncate table loyverse_item_mappings

curl.exe -s -o NUL -w "%{http_code}\n" -H "Authorization: Bearer 4ba30df4816b468b9076e1f838ca013d" \  https://api.loyverse.com/v1.0/stores
curl.exe -s -H "Authorization: Bearer 4ba30df4816b468b9076e1f838ca013d" "https://api.loyverse.com/v1.0/payment_types"

curl -H "Authorization: Bearer $LOYVERSE_ACCESS_TOKEN" \

curl -H "Authorization: Bearer 4ba30df4816b468b9076e1f838ca013d" \
"https://api.loyverse.com/v1.0/items?show_deleted=false&limit=250" | head -c 2000

 curl -X POST https://api.loyverse.com/v1.0/receipts \
 -H "Authorization: Bearer 4ba30df4816b468b9076e1f838ca013d" -H 'Content-Type: application/json' \
 -d '{"store_id":"2ff61289-a588-4cad-ad49-07482a99c139","order":"test-1","source":"restaurant-web","line_items":[{"variant_id":"f91e9222-9af2-4be0-89fc-2f9534e40f9c","quantity":1}],"payments":[{"payment_type_id":"5a9ffa93-07b9-48df-a607-47f1f1d568ea","money_amount":25}]}'