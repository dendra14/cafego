<?php

namespace Tests\Feature;

use App\Models\Menu;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class SeederTest extends TestCase
{
    public function test_seeder_mengisi_database_kosong_dengan_deskripsi_dan_gambar_berbeda(): void
    {
        $this->seed(DatabaseSeeder::class);

        $this->assertSame(2, User::count());
        $this->assertSame(5, Menu::count());
        $this->assertSame(5, Menu::pluck('description')->unique()->count());
        $this->assertSame(5, Menu::pluck('image')->unique()->count());
    }

    public function test_seeder_ulang_tidak_menimpa_data_yang_sudah_diubah(): void
    {
        $this->seed(DatabaseSeeder::class);

        Menu::where('name', 'Espresso')->update(['stock' => 7, 'price' => 19000]);
        $owner = User::where('username', 'owner01')->first();
        $owner->password = 'passwordBaru1';
        $owner->save();

        $this->seed(DatabaseSeeder::class);

        $espresso = Menu::where('name', 'Espresso')->first();
        $this->assertSame(7, $espresso->stock);
        $this->assertSame(19000, $espresso->price);
        $this->assertTrue(Hash::check('passwordBaru1', User::where('username', 'owner01')->first()->password));
        $this->assertSame(5, Menu::count());
        $this->assertSame(2, User::count());
    }
}
