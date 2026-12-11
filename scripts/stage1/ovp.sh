# usage: ovp.sh 'query-body' out.json   (retries flaky mirrors)
for i in 1 2 3 4 5 6; do
 for u in https://overpass.kumi.systems/api/interpreter https://maps.mail.ru/osm/tools/overpass/api/interpreter; do
  curl -s -m 150 --data-urlencode "data=[out:json][timeout:120];($1);out ${3:-tags center};" "$u" -o "$2"
  jq -e '.elements' "$2" >/dev/null 2>&1 && { echo "ok via $u (osm base $(jq -r .osm3s.timestamp_osm_base "$2"))" >&2; exit 0; }
 done; sleep 3
done; echo FAIL >&2; exit 1
