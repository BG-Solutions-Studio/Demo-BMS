-- trends_check_v2.lua - READ-ONLY check of the LM trends API, output to the Logs tab.
--   v2: + trends.fetchrangebyid(id, dates, resolution, timestamps) (read by trend ID, solves
--       duplicate names), rolling 24 h range with unix timestamps, fetch by name vs by ID
--       compared with the current object value. List of trends and library functions removed
--       (already checked in v1).
-- Run once as a Scheduled or Event script; it disables itself. Writes nothing.

-- CONFIG ------------------------------------------------------------
local TEST_ID = 19   -- trend ID to test (v1 list), e.g. 19 = Garaz / Temp. aktualna
---------------------------------------------------------------------

require('trends')

local t = db:getrow('SELECT * FROM trends WHERE id=?', TEST_ID)
if not t then log('trend ID ' .. TEST_ID .. ' not found') script.disable(_SCRIPTNAME) return end
local ga = knxlib.decodega(t.object)
log('TEST trend', 'ID=' .. t.id .. ' | ' .. tostring(t.category) .. ' | ' .. t.name .. ' | GA=' .. ga,
  'current object value: ' .. tostring(grp.getvalue(ga)))

local function d(x) local o = os.date('*t', x) return { year = o.year, month = o.month, day = o.day } end
local now = os.time()
local today = { start = d(now), ['end'] = d(now + 86400) }     -- today (end is exclusive)
local last24 = { start = now - 86400, ['end'] = now }          -- rolling 24 h (new firmware)
local week = { start = d(now - 6 * 86400), ['end'] = d(now + 86400) }

local function show(label, fn)
  local ok, res = pcall(fn)
  if not ok then log(label .. ': ERROR', tostring(res)) return end
  if type(res) ~= 'table' then log(label .. ': ' .. type(res), tostring(res)) return end
  local function s(v) if type(v) == 'table' then return os.date('%d.%m %H:%M', v[1]) .. '=' .. tostring(v[2]) end return tostring(v) end
  local first, last = {}, {}
  for i = 1, math.min(#res, 4) do first[#first + 1] = s(res[i]) end
  for i = math.max(1, #res - 3), #res do last[#last + 1] = s(res[i]) end
  log(label .. ': ' .. #res .. ' points', 'first: ' .. table.concat(first, ', '), 'last: ' .. table.concat(last, ', '))
end

-- same trend: by name (may hit another room with the same name) vs by ID
show('fetch NAME today 5min +ts', function() return trends.fetch(t.name, today, nil, true) end)
show('fetchrangebyid today 5min +ts', function() return trends.fetchrangebyid(t.id, today, nil, true) end)
show('fetchrangebyid last 24h 1h +ts', function() return trends.fetchrangebyid(t.id, last24, 3600, true) end)
show('fetchrangebyid week daily +ts', function() return trends.fetchrangebyid(t.id, week, 86400, true) end)

script.disable(_SCRIPTNAME)
