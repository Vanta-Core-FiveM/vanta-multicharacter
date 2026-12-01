-- Tests the server-side character creation checks in server.lua with stubbed FiveM/Vanta APIs.
local realPrint = print
-- Usage (from the repo root): lua tools/test_create_character.lua
local failures, passes = 0, 0
local function check(name, cond, detail)
    if cond then passes = passes + 1 else failures = failures + 1; realPrint('FAIL ' .. name .. (detail ~= nil and (': ' .. tostring(detail)) or '')) end
end

-- ── stubs ──
function vector3(x, y, z) return { x = x, y = y, z = z } end
function vector4(x, y, z, w) return { x = x, y = y, z = z, w = w } end
local netHandlers, localHandlers, clientEvents = {}, {}, {}
function RegisterNetEvent(name, fn) netHandlers[name] = fn end
function AddEventHandler(name, fn) localHandlers[name] = fn end
function TriggerClientEvent(name, target, ...) clientEvents[#clientEvents + 1] = { name = name, target = target, args = { ... } } end
function TriggerEvent() end
function GetCurrentResourceName() return 'vanta-multicharacter' end
function LoadResourceFile() return 'COUNTRIES' end
json = { decode = function(s) if s == 'COUNTRIES' then return { 'Albania', 'United States', 'Åland Islands' } end return {} end }
function GetResourceState() return 'missing' end
function DoesPlayerExist() return true end
function GetGameTimer() return 0 end
function Wait() end
function GetPlayerName() return 'Tester' end
local buckets = {}
function SetPlayerRoutingBucket(src, b) buckets[src] = b end
function GetPlayerRoutingBucket(src) return buckets[src] or 0 end
print = function() end
Lang = { t = function(_, key) return key end }

local existingRows = {}
MySQL = { query = setmetatable({ await = function() return existingRows end }, { __call = function() end }), single = { await = function() end } }

local loginCalls, players = {}, {}
local Core = {
    Config = { Integrations = { Inventory = 'inv', LogEvent = 'log' }, Compat = { QBCore = true } },
    Commands = { Add = function() end, Refresh = function() end },
    Functions = {
        GetPlayer = function(src) return players[src] end,
        GetIdentifier = function(_, idType) return idType == 'license' and 'license:abc' or nil end,
        CreateCallback = function() end,
    },
    Player = {
        Login = function(src, citizenid, newData)
            loginCalls[#loginCalls + 1] = { src = src, citizenid = citizenid, newData = newData }
            players[src] = { PlayerData = { source = src, citizenid = 'ABC12345', cid = newData and newData.cid, charinfo = newData and newData.charinfo or {}, position = vector4(1, 2, 3, 90) } }
            localHandlers['Vanta:Server:PlayerLoaded'](players[src])
            return true
        end,
    },
}
exports = setmetatable({}, { __index = function() return {
    GetCoreObject = function() return Core end,
    GetShared = function() return {} end,
} end })

assert(loadfile('config.lua'))()
Config.PlayersNumberOfCharacters = {}
Config.DefaultNumberOfCharacters = 3
assert(loadfile('server.lua'))()
local create = assert(netHandlers['vanta-multicharacter:server:createCharacter'])

local function attempt(data, rows)
    loginCalls, players, clientEvents, existingRows = {}, {}, {}, rows or {}
    source = 7
    create(data)
    return loginCalls[1]
end

local good = { firstname = 'Jane', lastname = 'Doe', birthdate = '1995-04-12', gender = 0, nationality = 'Albania', cid = 1 }
local function with(overrides)
    local t = {}
    for k, v in pairs(good) do t[k] = v end
    for k, v in pairs(overrides) do t[k] = v end
    return t
end

-- valid input is accepted, and only the allowed fields reach the core
local call = attempt(with({ phone = '5551234', account = 'US01Vanta123', job = { name = 'police' } }))
check('valid character logs in', call ~= nil)
if call then
    local ci = call.newData.charinfo
    check('only whitelisted charinfo fields', ci.phone == nil and ci.account == nil and ci.job == nil and ci.firstname == 'Jane')
    check('cid passed through', call.newData.cid == 1)
end

-- names
check('trims names', (attempt(with({ firstname = '  Jane  ' })) or {}).newData.charinfo.firstname == 'Jane')
check('strips markup', (attempt(with({ firstname = 'Ja<b>ne' })) or {}).newData.charinfo.firstname == 'Jabne')
check('rejects 1-char name', attempt(with({ firstname = 'J' })) == nil)
check('rejects 17-char name', attempt(with({ lastname = string.rep('a', 17) })) == nil)
check('accepts 16 multibyte chars', attempt(with({ lastname = string.rep('é', 16) })) ~= nil)
check('rejects non-string name', attempt(with({ firstname = { 'x' } })) == nil)
check('rejects invalid UTF-8', attempt(with({ firstname = 'Ja\255ne' })) == nil)

-- other fields
check('rejects bad birthdate', attempt(with({ birthdate = '12/04/1995' })) == nil)
check('rejects gender 2', attempt(with({ gender = 2 })) == nil)
check('accepts gender "1"', attempt(with({ gender = '1' })) ~= nil)
check('rejects unknown country', attempt(with({ nationality = 'Atlantis' })) == nil)
check('accepts multibyte country', attempt(with({ nationality = 'Åland Islands' })) ~= nil)
Config.customNationality = true
check('custom nationality allowed when enabled', attempt(with({ nationality = 'Atlantis' })) ~= nil)
Config.customNationality = false
check('rejects non-table payload', attempt('hello') == nil)

-- rejected input sends the player back to the selection screen
attempt(with({ firstname = 'J' }))
local sentBack = false
for _, e in ipairs(clientEvents) do if e.name == 'vanta-multicharacter:client:chooseChar' then sentBack = true end end
check('rejection reopens selection', sentBack)

-- slot rules
check('rejects cid 0', attempt(with({ cid = 0 })) == nil)
check('rejects cid above limit', attempt(with({ cid = 4 })) == nil)
check('rejects fractional cid', attempt(with({ cid = 1.5 })) == nil)
check('rejects taken cid', attempt(with({ cid = 2 }), { { cid = 2 } }) == nil)
check('accepts free cid', attempt(with({ cid = 3 }), { { cid = 1 }, { cid = 2 } }) ~= nil)
check('rejects when slots are full', attempt(with({ cid = 3 }), { { cid = 1 }, { cid = 2 }, { cid = 5 } }) == nil)
Config.PlayersNumberOfCharacters = { { license = 'license:abc', numberOfChars = 5 } }
check('per-license limit raises the cap', attempt(with({ cid = 5 })) ~= nil)
Config.PlayersNumberOfCharacters = {}

-- already playing
loginCalls, clientEvents, existingRows = {}, {}, {}
players = { [7] = { PlayerData = {} } }
source = 7
create(good)
check('no new character while already playing', #loginCalls == 0)

-- loadUserData uses the server position, not one from the client
local load = assert(netHandlers['vanta-multicharacter:server:loadUserData'])
Config.SkipSelection = true
loginCalls, players, clientEvents = {}, {}, {}
source = 7
load('ABC12345')
local spawnEvent
for _, e in ipairs(clientEvents) do if e.name == 'vanta-multicharacter:client:spawnLastLocation' then spawnEvent = e end end
check('skip-selection spawns at server position', spawnEvent and spawnEvent.args[1].w == 90 and spawnEvent.args[2].citizenid == 'ABC12345')
loginCalls = {}
load({ citizenid = 'ABC12345', position = { x = 0 } })
check('loadUserData rejects a table instead of a citizen id', #loginCalls == 0)

-- character selection is a private world, so players picking characters can't hear or see each other
buckets = {}
source = 11
localHandlers['playerJoining']()
source = 12
localHandlers['playerJoining']()
check('joining players get their own world', buckets[11] and buckets[12] and buckets[11] ~= buckets[12] and buckets[11] ~= 0)
players = { [11] = { PlayerData = {} } }
source = 12
netHandlers['Vanta:Server:OnPlayerLoaded']()
check('no character loaded: stays in the private world', buckets[12] ~= 0)
source = 11
netHandlers['Vanta:Server:OnPlayerLoaded']()
check('spawned in: back to the shared world', buckets[11] == 0)
buckets[11] = 555 -- moved somewhere else (an apartment)
netHandlers['Vanta:Server:OnPlayerLoaded']()
check('a bucket set by another resource is left alone', buckets[11] == 555)

realPrint(('%d passed, %d failed'):format(passes, failures))
os.exit(failures == 0 and 0 or 1)
