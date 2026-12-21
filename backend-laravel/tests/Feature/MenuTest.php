<?php

namespace Tests\Feature;

use Tests\TestCase;

class MenuTest extends TestCase
{
    public function test_tc06_search_dan_category_hanya_mengembalikan_menu_sesuai(): void
    {
        $this->makeMenu(['name' => 'Cafe Latte', 'category' => 'Coffee']);
        $this->makeMenu(['name' => 'Matcha Latte', 'category' => 'Non Coffee']);
        $this->makeMenu(['name' => 'Espresso', 'category' => 'Coffee']);
        $this->makeMenu(['name' => 'Latte Arsip', 'category' => 'Coffee', 'is_active' => false]);

        $res = $this->api('GET', '/menus?search=latte&category=Coffee')->assertOk();

        $this->assertSame(['Cafe Latte'], collect($res->json('data'))->pluck('name')->all());
    }

    public function test_sort_dan_pagination(): void
    {
        $this->makeMenu(['name' => 'A', 'price' => 10000]);
        $this->makeMenu(['name' => 'B', 'price' => 30000]);
        $this->makeMenu(['name' => 'C', 'price' => 20000]);

        $this->api('GET', '/menus?sort=price_desc&limit=2')
            ->assertOk()
            ->assertJsonPath('data.0.name', 'B')
            ->assertJsonPath('data.1.name', 'C')
            ->assertJsonPath('meta.total', 3)
            ->assertJsonPath('meta.last_page', 2);
    }

    public function test_hpp_hanya_terlihat_oleh_owner(): void
    {
        $menu = $this->makeMenu(['cost' => 7000]);

        $this->api('GET', "/menus/{$menu->id}")->assertOk()->assertJsonMissingPath('cost');
        $this->api('GET', "/menus/{$menu->id}", [], $this->tokenFor($this->makeUser('kasir')))->assertJsonMissingPath('cost');
        $this->api('GET', "/menus/{$menu->id}", [], $this->tokenFor($this->makeUser('owner')))->assertJsonPath('cost', 7000);
    }

    public function test_tc07_detail_menu_id_tidak_ada_404(): void
    {
        $this->api('GET', '/menus/aaaaaaaaaaaaaaaaaaaaaaaa')->assertNotFound();
        $this->api('GET', '/menus/bukan-object-id')->assertNotFound();
    }

    public function test_tc08_owner_tambah_menu_valid_201_harga_tidak_valid_422(): void
    {
        $owner = $this->tokenFor($this->makeUser('owner'));
        $valid = ['name' => 'Kopi Susu', 'category' => 'Coffee', 'price' => 22000, 'cost' => 9000, 'stock' => 15];

        $this->api('POST', '/menus', $valid, $owner)->assertCreated()->assertJsonPath('menu.name', 'Kopi Susu');
        $this->api('POST', '/menus', ['price' => -1] + $valid, $owner)
            ->assertStatus(422)->assertJsonValidationErrors(['price']);
        $this->api('POST', '/menus', ['category' => 'Drink'] + $valid, $owner)
            ->assertStatus(422)->assertJsonValidationErrors(['category']);
    }

    public function test_tc09_tambah_menu_dengan_token_kasir_403(): void
    {
        $kasir = $this->tokenFor($this->makeUser('kasir'));

        $this->api('POST', '/menus', ['name' => 'X', 'category' => 'Coffee', 'price' => 1, 'cost' => 0, 'stock' => 1], $kasir)
            ->assertForbidden();
    }

    public function test_kasir_boleh_update_stok(): void
    {
        $menu = $this->makeMenu(['stock' => 3]);
        $kasir = $this->tokenFor($this->makeUser('kasir'));

        $this->api('PATCH', "/menus/{$menu->id}/stock", ['stock' => 25], $kasir)->assertOk();
        $this->assertSame(25, $menu->fresh()->stock);

        $this->api('PATCH', "/menus/{$menu->id}/stock", ['stock' => -1], $kasir)->assertStatus(422);
    }

    public function test_owner_ubah_dan_arsipkan_menu(): void
    {
        $menu = $this->makeMenu(['name' => 'Lama', 'price' => 10000]);
        $owner = $this->tokenFor($this->makeUser('owner'));

        $this->api('PUT', "/menus/{$menu->id}", ['name' => 'Baru', 'price' => 12000], $owner)
            ->assertOk()->assertJsonPath('menu.name', 'Baru')->assertJsonPath('menu.price', 12000);

        $this->api('DELETE', "/menus/{$menu->id}", [], $owner)->assertOk();
        $this->assertFalse($menu->fresh()->is_active);
        $this->api('GET', "/menus/{$menu->id}")->assertNotFound();
    }
}
