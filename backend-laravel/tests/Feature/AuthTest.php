<?php

namespace Tests\Feature;

use Tests\TestCase;

class AuthTest extends TestCase
{
    public function test_tc01_login_benar_mengembalikan_token_jwt(): void
    {
        $user = $this->makeUser('owner', ['username' => 'owner01']);

        $this->api('POST', '/auth/login', ['username' => 'owner01', 'password' => 'password123'])
            ->assertOk()
            ->assertJsonStructure(['token', 'token_type', 'expires_in', 'user' => ['id', 'name', 'role']])
            ->assertJsonPath('user.role', 'owner')
            ->assertJsonPath('expires_in', 480 * 60);

        $this->assertNotNull($user->fresh()->last_login_at);
    }

    public function test_tc02_password_salah_401_tanpa_token(): void
    {
        $this->makeUser('owner', ['username' => 'owner01']);

        $this->api('POST', '/auth/login', ['username' => 'owner01', 'password' => 'salah'])
            ->assertStatus(401)
            ->assertJsonMissingPath('token');
    }

    public function test_tc03_field_kosong_422(): void
    {
        $this->api('POST', '/auth/login', [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['username', 'password']);
    }

    public function test_tc04_lebih_dari_5_percobaan_per_menit_429(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->api('POST', '/auth/login', ['username' => 'x', 'password' => 'y'])->assertStatus(401);
        }

        $this->api('POST', '/auth/login', ['username' => 'x', 'password' => 'y'])->assertStatus(429);
    }

    public function test_nosql_injection_pada_login_ditolak(): void
    {
        $this->makeUser('owner');

        $this->api('POST', '/auth/login', ['username' => ['$ne' => null], 'password' => ['$ne' => null]])
            ->assertStatus(422);
    }

    public function test_akun_nonaktif_tidak_bisa_login(): void
    {
        $this->makeUser('kasir', ['username' => 'kasir01', 'is_active' => false]);

        $this->api('POST', '/auth/login', ['username' => 'kasir01', 'password' => 'password123'])
            ->assertStatus(403);
    }

    public function test_endpoint_terproteksi_tanpa_token_atau_token_palsu_401(): void
    {
        $this->api('GET', '/auth/me')->assertStatus(401);
        $this->api('GET', '/auth/me', [], 'token.palsu.sekali')->assertStatus(401);
        $this->api('GET', '/orders')->assertStatus(401);
    }

    public function test_token_kasir_pada_endpoint_owner_403(): void
    {
        $kasir = $this->tokenFor($this->makeUser('kasir'));

        $this->api('GET', '/dashboard/summary', [], $kasir)->assertStatus(403);
        $this->api('GET', '/users', [], $kasir)->assertStatus(403);
        $this->api('POST', '/auth/register', [], $kasir)->assertStatus(403);
    }

    public function test_auth_me_mengembalikan_profil(): void
    {
        $user = $this->makeUser('owner');

        $this->api('GET', '/auth/me', [], $this->tokenFor($user))
            ->assertOk()
            ->assertJsonPath('username', $user->username)
            ->assertJsonMissingPath('password');
    }

    public function test_logout_mencabut_token(): void
    {
        $token = $this->tokenFor($this->makeUser('owner'));

        $this->api('POST', '/auth/logout', [], $token)->assertOk();
        $this->api('GET', '/auth/me', [], $token)->assertStatus(401);
    }
}
