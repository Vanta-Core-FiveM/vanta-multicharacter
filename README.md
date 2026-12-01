# vanta-multicharacter

Character selection and creation for [Vanta Core](https://github.com/Vanta-Core-FiveM/vanta-core). Forked from qb-multicharacter.

## Features

- Up to 5 characters per player by default, with per-license limits in `config.lua`
- Character information shown during selection, and optional character deletion
- New characters are validated on the server: name (2-16 characters), birth date, gender and nationality.
  Slot limits are enforced on the server too, not only in the UI.

## Requirements

- [vanta-core](https://github.com/Vanta-Core-FiveM/vanta-core)
- [vanta-spawn](https://github.com/Vanta-Core-FiveM/vanta-spawn), the spawn selector
- [oxmysql](https://github.com/overextended/oxmysql)

### Optional

These are used when they are running (the qb ones through Vanta Core's QBCore compatibility):

- qb-apartments: new characters pick a starting apartment (turn off with `Config.StartingApartment`)
- [vanta-clothing](https://github.com/Vanta-Core-FiveM/vanta-clothing): character appearance and the first-character creator
- qb-weathersync: weather is paused while choosing a character
- qb-houses / qb-garages: house and garage locations are sent on login
- the inventory set in Vanta Core's `Config.Integrations.Inventory`: starter items

## Installation

Put this folder in your `resources` directory and add, after `vanta-core`:

```cfg
ensure vanta-multicharacter
ensure vanta-spawn
```

The resource also answers to the `qb-multicharacter` name and its events, so qb resources that call it keep working.

## Credits

Based on qb-multicharacter by the QBCore Framework team and contributors; their history is kept in this repository's git log.

## License

    vanta-multicharacter
    Copyright (C) 2026 Vanta Core contributors

    Based on qb-multicharacter, QBCore Framework
    Copyright (C) 2021 Joshua Eger

    This program is free software: you can redistribute it and/or modify
    it under the terms of the GNU General Public License as published by
    the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    This program is distributed in the hope that it will be useful,
    but WITHOUT ANY WARRANTY; without even the implied warranty of
    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
    GNU General Public License for more details.

    You should have received a copy of the GNU General Public License
    along with this program.  If not, see <https://www.gnu.org/licenses/>
